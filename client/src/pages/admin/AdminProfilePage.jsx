import PageHeader from "../../components/layout/PageHeader.jsx";
import SecurityProfileForm from "../../features/profile/components/SecurityProfileForm.jsx";

export default function AdminProfilePage() {
  return (
    <>
      <PageHeader
        title="Admin profile"
        description="Manage your contact details, designation, and ID card photo."
      />
      <SecurityProfileForm />
    </>
  );
}
