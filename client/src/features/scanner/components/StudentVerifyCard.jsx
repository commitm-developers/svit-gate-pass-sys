import StatusBadge from "../../../components/ui/StatusBadge.jsx";
import StatusProgress from "../../gatepass/components/StatusProgress.jsx";

export default function StudentVerifyCard({ result }) {
  return (
    <article className="card">
      <div className="row-between">
        <h2>{result.student?.name || result.name || "Student"}</h2>
        <StatusBadge status={result.status} />
      </div>
      {result.status && <StatusProgress status={result.status} />}
      <p>{result.student?.studentId || result.studentId || "Student details verified"}</p>
      {result.reason && <p>Reason: {result.reason}</p>}
    </article>
  );
}
