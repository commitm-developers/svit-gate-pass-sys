
from fastapi import FastAPI, UploadFile, File, Form, HTTPException
from fastapi.middleware.cors import CORSMiddleware

from app.verifier import (
    verify_certificate,
    extract_receipt_text,
    parse_fee_receipt,
    validate_fee_amounts,
    compare_identity_fields
)


app = FastAPI(
    title="SVIT AI Document Verification",
    description="AI-assisted fee receipt and document verification",
    version="1.1.0"
)


app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


MAX_FILE_SIZE = 5 * 1024 * 1024

ALLOWED_EXTENSIONS = {
    ".pdf", ".jpg", ".jpeg", ".png"
}


@app.get("/")
def home():
    return {
        "success": True,
        "service": "SVIT AI Document Verification",
        "status": "running"
    }


@app.get("/health")
def health():
    return {
        "success": True,
        "status": "healthy"
    }


# New SBI fee receipt verification endpoint

@app.post("/verify/fee-receipt")
async def verify_fee_receipt(
    receipt: UploadFile = File(...),
    student_name: str = Form(...),
    phone: str = Form(...),
    email: str = Form(...)
):
    filename = receipt.filename or ""

    extension = (
        "." + filename.lower().split(".")[-1]
        if "." in filename else ""
    )

    if extension not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail="Only PDF, JPG, JPEG and PNG files are allowed."
        )

    try:
        file_bytes = await receipt.read()

        if not file_bytes:
            raise HTTPException(
                status_code=400,
                detail="Uploaded file is empty."
            )

        if len(file_bytes) > MAX_FILE_SIZE:
            raise HTTPException(
                status_code=413,
                detail="Maximum file size is 5 MB."
            )

        extracted_text, extraction_method = extract_receipt_text(
            file_bytes,
            filename
        )

        if not extracted_text.strip():
            raise HTTPException(
                status_code=422,
                detail="Unable to extract readable receipt information."
            )

        fields = parse_fee_receipt(extracted_text)

        document_valid = (
            "sb collect" in extracted_text.lower()
            or "sbcollect" in extracted_text.lower()
            or "state bank collect" in extracted_text.lower()
        )

        identity_validation = compare_identity_fields(
            fields,
            {
                "student_name": student_name,
                "phone": phone,
                "email": email
            }
        )

        fee_validation = validate_fee_amounts(
            hostel_fee=fields.get("hostel_fee"),
            mess_fee=fields.get("mess_fee"),
            tuition_fee=fields.get("tuition_fee"),
            transaction_charge=fields.get("transaction_charge"),
            total_amount=fields.get("total_amount")
        )

        all_checks_passed = (
            document_valid
            and identity_validation["all_matched"]
            and fee_validation["recommendation"] == "READY_FOR_ADMIN_REVIEW"
        )

        recommendation = (
            "READY_FOR_ADMIN_REVIEW"
            if all_checks_passed
            else "MANUAL_REVIEW"
        )

        return {
            "success": True,
            "message": "Fee receipt analysis completed.",
            "data": {
                "document_type": (
                    "SB_COLLECT_RECEIPT"
                    if document_valid
                    else "UNRECOGNIZED_DOCUMENT"
                ),
                "extraction_method": extraction_method,
                "extracted_fields": fields,
                "identity_validation": identity_validation,
                "fee_validation": fee_validation,
                "recommendation": recommendation,
                "admin_decision_required": True,
                "payment_authenticity_verified": False
            }
        }

    except HTTPException:
        raise

    except Exception:
        raise HTTPException(
            status_code=500,
            detail="Fee receipt analysis failed. Please try again or request manual review."
        )

    finally:
        await receipt.close()


        # Extract receipt text
        extracted_text, extraction_method = extract_receipt_text(
            file_bytes,
            filename
        )

        if not extracted_text.strip():
            raise HTTPException(
                status_code=422,
                detail="Unable to extract readable receipt information."
            )

        # Parse receipt fields
        fields = parse_fee_receipt(extracted_text)

        # Detect expected SBI Collect receipt format
        document_valid = (
            "sb collect" in extracted_text.lower()
            or "sbcollect" in extracted_text.lower()
            or "state bank collect" in extracted_text.lower()
        )

        # Validate mandatory fees and total
        fee_validation = validate_fee_amounts(
            hostel_fee=fields.get("hostel_fee"),
            mess_fee=fields.get("mess_fee"),
            tuition_fee=fields.get("tuition_fee"),
            transaction_charge=fields.get("transaction_charge"),
            total_amount=fields.get("total_amount")
        )

        # Document format must also be recognizable.
        if not document_valid:
            recommendation = "MANUAL_REVIEW"
        else:
            recommendation = fee_validation["recommendation"]

        return {
            "success": True,
            "message": "Fee receipt analysis completed.",

            "data": {
                "document_type": (
                    "SB_COLLECT_RECEIPT"
                    if document_valid
                    else "UNRECOGNIZED_DOCUMENT"
                ),

                "extraction_method": extraction_method,

                "extracted_fields": fields,

                "fee_validation": fee_validation,

                "recommendation": recommendation,

                "admin_decision_required": True,

                "payment_authenticity_verified": False
            }
        }




# Keep the old endpoint temporarily for compatibility.
@app.post("/verify/hostel-certificate")
async def verify_hostel_certificate(
    certificate: UploadFile = File(...),
    student_name: str = Form(None),
    college_name: str = Form(None),
    hostel_name: str = Form(None),
    room_number: str = Form(None)
):

    filename = certificate.filename or ""

    extension = (
        "." + filename.lower().split(".")[-1]
        if "." in filename else ""
    )

    if extension not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail="Only PDF, JPG, JPEG and PNG files are allowed."
        )

    try:
        file_bytes = await certificate.read()

        if not file_bytes:
            raise HTTPException(
                status_code=400,
                detail="Uploaded file is empty."
            )

        if len(file_bytes) > MAX_FILE_SIZE:
            raise HTTPException(
                status_code=413,
                detail="Maximum file size is 5 MB."
            )

        expected_details = {
            "student_name": student_name,
            "college_name": college_name,
            "hostel_name": hostel_name,
            "room_number": room_number
        }

        result = verify_certificate(
            file_bytes=file_bytes,
            filename=filename,
            expected_details=expected_details
        )

        return {
            "success": True,
            "message": "Certificate analysis completed.",
            "data": result
        }

    except HTTPException:
        raise

    except Exception:
        raise HTTPException(
            status_code=500,
            detail="Document verification failed."
        )

    finally:
        await certificate.close()
