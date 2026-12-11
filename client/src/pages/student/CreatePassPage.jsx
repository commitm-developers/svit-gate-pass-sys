import PageHeader from "../../components/layout/PageHeader.jsx";
import PassForm from "../../features/gatepass/components/PassForm.jsx";

export default function CreatePassPage() {
  return (
    <>
      <PageHeader
        title="Request a gate pass"
        description="Choose when you leave and when you expect to return. Your pass and QR are created instantly."
      />
      <PassForm />
    </>
  );
}
