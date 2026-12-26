import { useState } from "react";
import Button from "../../../components/ui/Button.jsx";
import Input from "../../../components/ui/Input.jsx";

export default function ManualSearch({ onSearch, isSearching = false }) {
  const [query, setQuery] = useState("");

  function submit(event) {
    event.preventDefault();
    const trimmed = query.trim();
    if (!trimmed) return;
    onSearch?.(trimmed);
  }

  return (
    <form className="form-stack glass scanner-panel-card" onSubmit={submit}>
      <Input
        label="Pass number or student username"
        required
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder="e.g. GP-2612-0001 or student username"
      />
      <Button type="submit" variant="secondary" disabled={isSearching}>
        {isSearching ? "Searching..." : "Search"}
      </Button>
    </form>
  );
}
