import PageHeader from "../../components/layout/PageHeader.jsx";
import SecurityProfileForm from "../../features/profile/components/SecurityProfileForm.jsx";

export default function SecurityProfilePage() {
  return (
    <>
      <PageHeader
        title="Staff profile"
        description="Manage your contact details, security ID, and ID card photo."
      />
      <SecurityProfileForm />
    </>
  );
}
