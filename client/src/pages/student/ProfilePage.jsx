import PageHeader from "../../components/layout/PageHeader.jsx";
import StudentProfileForm from "../../features/profile/components/StudentProfileForm.jsx";

export default function ProfilePage() {
  return (
    <>
      <PageHeader
        title="My profile"
        description="Complete all four steps to request a gate pass."
      />
      <StudentProfileForm />
    </>
  );
}
