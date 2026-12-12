## Extra rules: this issue is security-sensitive (auth, roles, QR, scan, uploads)

Before coding, list in 5 lines: who could abuse this, and how (stolen cookie, replayed QR, student calling a guard route,
two guards at once, another student's id in the URL). Then make sure each threat has a test.

Required tests (as far as they apply): no login -> 401; wrong role -> 403; other user's data -> 403 or 404;
tampered, expired or reused token; a second request after the state already changed (double exit, double entry);
two requests at the same time (use an atomic update such as findOneAndUpdate with the expected current status);
mass assignment (role, status, studentId, isActive sent in the body must be ignored); objects instead of strings in
fields (NoSQL injection); uploads with the wrong type or size.

Rules: no secrets, tokens or cookies in logs or responses. Compare tokens in constant time. The QR token holds no personal
data. Status changes go only through the pass state machine service. Check `isActive` from the database, not only the token.

Add a `## Security notes` section to the PR body: the threats you considered and the test that covers each.
If you cannot cover a threat, say so there. Do not hide it.
