# SVIT Gate Pass System — User Guides

Short, role-based guides for using the **SVIT Gate Pass System (SGPS)** in production and staging.

| Role                      | Guide                                                  | Primary Screens                                                     |
| ------------------------- | ------------------------------------------------------ | ------------------------------------------------------------------- |
| **Student**               | [Student Guide](./student-guide.md)                    | Dashboard, Profile & Certificate, Request a Pass, Pass History & QR |
| **Security Guard**        | [Security Guide & Gate Procedure](./security-guide.md) | Gate Procedure, QR Scanner, Manual Search, Currently Out            |
| **Admin / Hostel Rector** | [Admin Guide](./admin-guide.md)                        | Admin Dashboard, CSV Export, Student Verification, Security Staff   |

## Sign In

All roles sign in at `/login` using either their **email** or **username** and password.

![Login screen](./images/login.png)

> [!NOTE]
> If you forget your password, use **Forgot password** on `/login` to request a reset link. All active sessions are revoked when a password is reset.
