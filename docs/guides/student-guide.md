# Student User Guide

This guide covers how hostel students register, complete their profile, request a gate pass, and present their QR pass at the campus gate.

---

## 1. Sign In & Dashboard

1. Open `/login` and sign in with your student **email or username** and password.
2. You land on the **Student Dashboard** (`/student`), which shows:
   - Your **active pass** status and progress tracker (when a pass is `GENERATED`, `OUT`, or `OVERDUE`)
   - Summary counts (total passes, completed trips, on-time returns)
   - Your recent outing timeline

![Student dashboard](./images/student-dashboard.png)

---

## 2. Complete Your Profile

Before you can request a gate pass, your profile at `/student/profile` must be complete:

1. Fill in your personal, academic, and hostel details (PRN/enrollment number, department, year, hostel block, room number, and parent/emergency contact).
2. Capture your **live photo** using the browser camera (gallery uploads are disabled for identity verification).
3. Upload your **hostel certificate** (PDF, JPG, or PNG, max 5 MB).
4. Save your profile.

![Student profile](./images/student-profile.png)

> [!TIP]
> Ensure browser camera permission is allowed so the live photo capture works smoothly.

---

## 3. Request a Gate Pass

1. Open **Request a pass** (`/student/passes/new`).
2. Enter your **destination**, **reason/purpose**, **out date & time**, and **expected return date & time** (all times are in **IST**).
3. Submit the form to generate a pass (`GP-YYMM-####`) with a signed **QR code**.

![Request a gate pass](./images/student-create-pass.png)

> [!IMPORTANT]
> You can only have **one active pass** (`GENERATED`, `OUT`, or `OVERDUE`) at a time. Complete or cancel your current pass before requesting a new one.

---

## 4. View, Download, or Cancel a Pass

1. Open **Pass history** (`/student/passes`) to see all your past and active passes, filter by status or date range, and view details.

![Student pass history](./images/student-passes.png)

2. Click **View pass** to open the digital gate pass slip with your **QR code** and **Download pass** option (saves a PNG image for offline use at the gate).

![Active gate pass QR slip](./images/student-pass-qr.png)

3. If your plans change before leaving campus, click **Cancel pass** on a `GENERATED` pass and confirm the dialog. Once you have exited (`OUT`), a pass can no longer be cancelled.
