import { useState } from "react";
import Button from "../../../components/ui/Button.jsx";
import Input from "../../../components/ui/Input.jsx";
import { isValidEmail } from "../../../utils/validators.js";

const USERNAME_PATTERN = /^[a-z0-9_.-]+$/;
const PASSWORD_LETTER = /[A-Za-z]/;
const PASSWORD_NUMBER = /[0-9]/;

const INITIAL_FORM = { name: "", username: "", email: "", password: "" };

function validateSecurityForm(values) {
  const errors = {};
  const username = values.username.trim().toLowerCase();
  const email = values.email.trim().toLowerCase();
  const password = values.password;
  const name = values.name.trim();

  if (name.length > 100) {
    errors.name = "Name must be at most 100 characters.";
  }

  if (username.length < 3 || username.length > 30) {
    errors.username = "Username must be between 3 and 30 characters.";
  } else if (!USERNAME_PATTERN.test(username)) {
    errors.username = "Username may only contain letters, numbers, dots, underscores, and hyphens.";
  }

  if (!email || !isValidEmail(email)) {
    errors.email = "Please provide a valid email address.";
  }

  if (password.length < 8) {
    errors.password = "Password must be at least 8 characters.";
  } else if (!PASSWORD_LETTER.test(password) || !PASSWORD_NUMBER.test(password)) {
    errors.password = "Password must contain at least one letter and one number.";
  }

  return errors;
}

export default function SecurityForm({ onSubmit, isPending = false, serverFieldErrors = {} }) {
  const [form, setForm] = useState(INITIAL_FORM);
  const [localErrors, setLocalErrors] = useState({});

  const errors = { ...serverFieldErrors, ...localErrors };

  function updateField(field, value) {
    setForm((prev) => ({ ...prev, [field]: value }));
    setLocalErrors((prev) => ({ ...prev, [field]: undefined }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    const nextErrors = validateSecurityForm(form);
    setLocalErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    const payload = {
      username: form.username.trim().toLowerCase(),
      email: form.email.trim().toLowerCase(),
      password: form.password,
      ...(form.name.trim() ? { name: form.name.trim() } : {}),
    };

    const ok = await onSubmit?.(payload);
    if (ok !== false) {
      setForm(INITIAL_FORM);
    }
  }

  return (
    <form className="form-stack" onSubmit={handleSubmit} noValidate>
      <div className="profile-fields">
        <Input
          label="Full name"
          name="name"
          value={form.name}
          onChange={(e) => updateField("name", e.target.value)}
          error={errors.name}
          placeholder="e.g. Ramesh Kumar"
        />
        <Input
          label="Username"
          name="username"
          required
          value={form.username}
          onChange={(e) => updateField("username", e.target.value)}
          error={errors.username}
          placeholder="e.g. guard_01"
        />
      </div>
      <div className="profile-fields">
        <Input
          label="Email"
          name="email"
          type="email"
          required
          value={form.email}
          onChange={(e) => updateField("email", e.target.value)}
          error={errors.email}
          placeholder="guard@svit.edu.in"
        />
        <Input
          label="Password"
          name="password"
          type="password"
          required
          value={form.password}
          onChange={(e) => updateField("password", e.target.value)}
          error={errors.password}
          placeholder="Min 8 chars, letter + number"
        />
      </div>
      <div className="form-actions-row">
        <Button type="submit" disabled={isPending}>
          {isPending ? "Adding..." : "Add staff"}
        </Button>
      </div>
    </form>
  );
}
