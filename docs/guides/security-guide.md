# Security Guard User Guide & Gate Procedure

This guide covers daily gate operations for **Security Guards** using SGPS on a mobile phone or gate tablet.

---

## 1. Security Dashboard (`/security`)

After signing in at `/login`, you land on the **Security Dashboard**:

- **Scan QR** button for immediate gate verification
- Live counts of **Currently Out** and **Overdue** students
- **Currently Out** table (auto-refreshes every ~30 seconds), with `OVERDUE` students highlighted at the top

![Security dashboard](./images/security-dashboard.png)

---

## 2. Standard Gate Procedure

Follow this procedure for every student exiting or entering the campus gate:

### A. Exit Procedure (`GENERATED` → `OUT`)

1. Open **Scanner** (`/security/scanner`).
2. Point the camera at the student's QR pass (or use **Manual Search** if the camera cannot read the screen).
3. **Verify identity visually:**
   - Compare the student's **live photo**, **name**, **PRN/ID**, and **hostel room** on the verification card against the student at the gate.
   - Check the **destination**, **purpose**, and **valid window** (IST).
4. Tap **Done** (Exit) to record the exit.
   - Status changes to `OUT` and the exit timestamp + guard name are logged.

### B. Entry Procedure (`OUT` / `OVERDUE` → `RETURNED`)

1. Scan the student's QR pass (or look up by pass number / username in **Manual Search**).
2. Confirm the student's identity on the verification card.
3. Tap **Student In** (Entry) to record their return.
   - Status changes to `RETURNED`. If the return is past the expected return time plus grace period, it is automatically flagged as **Late**.

![Mobile QR scanner and manual lookup](./images/security-scanner.png)

---

## 3. Manual Search Fallback

If camera scanning is unavailable (glare, cracked screen, or camera permission blocked):

1. Scroll to **Pass number or student username** on `/security/scanner`.
2. Enter the pass number (e.g., `GP-DEMO-0001`) or the student's username and tap **Search**.
3. Review the verification card and tap **Done** or **Student In**.

![Scanner verification and manual search](./images/security-verify-card.png)

---

## 4. Handling Invalid & Error States

If a pass cannot be used, SGPS displays a clear error state—**do not allow exit** until resolved:

| Error / State       | Meaning                                                | Action to Take                                                           |
| ------------------- | ------------------------------------------------------ | ------------------------------------------------------------------------ |
| `PASS_EXPIRED`      | Pass validity window ended before exit                 | Ask student to request a new pass                                        |
| `PASS_CANCELLED`    | Student cancelled the pass                             | Ask student to request a new pass                                        |
| `PASS_ALREADY_USED` | Pass is already `RETURNED`                             | Ask student to request a new pass                                        |
| `QR_NOT_YET_VALID`  | Student is trying to exit too early before `validFrom` | Wait until the valid window begins                                       |
| `QR_INVALID`        | Tampered or malformed QR code                          | Do not allow exit; verify via Manual Search or escalate to Hostel Rector |

> [!CAUTION]
> Never allow a second exit scan on a pass that is already `OUT`. If a student needs to leave again after returning, they must generate a new pass.
