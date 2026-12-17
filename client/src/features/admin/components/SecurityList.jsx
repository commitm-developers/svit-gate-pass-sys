import EmptyState from "../../../components/common/EmptyState.jsx";
import Button from "../../../components/ui/Button.jsx";

export default function SecurityList({
  staff = [],
  onSelect,
  onDeactivate,
  deactivatingId = null,
}) {
  if (!staff.length) return <EmptyState title="No security staff found" />;
  return (
    <div className="solid staff-list-card">
      <ul className="data-list">
        {staff.map((person) => {
          const id = person.id || person._id;
          const isActive = person.isActive !== false;
          return (
            <li key={id} className="row-between staff-list-item">
              <div>
                <strong>{person.name || person.username}</strong>{" "}
                {person.username && <span>@{person.username}</span>} <span>{person.email}</span>
              </div>
              <div className="staff-list-actions">
                <span className={isActive ? "badge badge-complete" : "badge badge-incomplete"}>
                  {isActive ? "Active" : "Deactivated"}
                </span>
                {onSelect && (
                  <Button type="button" variant="secondary" onClick={() => onSelect(id)}>
                    View profile
                  </Button>
                )}
                {isActive && onDeactivate && (
                  <Button
                    type="button"
                    variant="secondary"
                    disabled={deactivatingId === id}
                    onClick={() => onDeactivate(id)}
                  >
                    {deactivatingId === id ? "Deactivating..." : "Deactivate"}
                  </Button>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
