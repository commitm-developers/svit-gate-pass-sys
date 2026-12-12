import { PROFILE_STEPS } from "../utils/profileValidation.js";

export default function ProfileSteps({
  currentStep = 0,
  onStepChange,
  percentage = 0,
  isComplete = false,
}) {
  return (
    <div className="profile-progress-header">
      <div className="profile-progress-meta">
        <span className="profile-progress-label">
          Profile completion: <strong>{percentage}%</strong>
        </span>
        <span className={isComplete ? "badge badge-complete" : "badge badge-incomplete"}>
          {isComplete ? "Complete" : "Incomplete"}
        </span>
      </div>
      <div
        className="profile-progress-track"
        role="progressbar"
        aria-label="Profile completion percentage"
        aria-valuenow={percentage}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        <div className="profile-progress-fill" style={{ width: `${percentage}%` }} />
      </div>

      <ol className="steps" aria-label="Profile steps">
        {PROFILE_STEPS.map((step, index) => {
          const isActive = index === currentStep;
          const isVisited = index < currentStep;
          const className = [
            "step",
            isActive ? "step-active" : "",
            isVisited ? "step-completed" : "",
          ]
            .filter(Boolean)
            .join(" ");

          return (
            <li className={className} key={step.id}>
              {onStepChange ? (
                <button
                  type="button"
                  className="step-button"
                  onClick={() => onStepChange(index)}
                  aria-current={isActive ? "step" : undefined}
                >
                  <span>{index + 1}</span>
                  {step.label}
                </button>
              ) : (
                <>
                  <span>{index + 1}</span>
                  {step.label}
                </>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
