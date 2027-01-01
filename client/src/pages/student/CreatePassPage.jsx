import { useState } from "react";
import { Link } from "react-router-dom";
import PageHeader from "../../components/layout/PageHeader.jsx";
import { ROUTES } from "../../constants/routes.js";
import PassCard from "../../features/gatepass/components/PassCard.jsx";
import PassForm from "../../features/gatepass/components/PassForm.jsx";
import { useProfile } from "../../features/profile/hooks/useProfile.js";

export default function CreatePassPage() {
  const [created, setCreated] = useState(null);
  const { data: profileData } = useProfile();
  const student = profileData?.profile;

  return (
    <>
      <PageHeader
        title="Request a gate pass"
        description="Choose when you leave and when you expect to return. Your request is sent to the admin for approval."
      />
      <PassForm onSuccess={setCreated} />
      {created && (
        <div className="content-section stack">
          {created.pass?.status === "PENDING" || !created.qrToken ? (
            <section className="card" role="status">
              <p className="field-label">Pending Admin Approval</p>
              <p className="field-hint">
                Your gate pass request is pending admin approval. You will receive the gate pass
                once approved.
              </p>
            </section>
          ) : (
            <PassCard pass={created.pass} qrToken={created.qrToken} student={student} />
          )}
          <div>
            <Link className="button button-secondary" to={ROUTES.HISTORY}>
              View pass history
            </Link>
          </div>
        </div>
      )}
    </>
  );
}
