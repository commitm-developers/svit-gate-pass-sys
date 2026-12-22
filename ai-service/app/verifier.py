from decimal import Decimal, InvalidOperation
import re
import difflib

import cv2
import numpy as np
import pymupdf
import pytesseract

from pytesseract import Output


# Windows Tesseract installation
pytesseract.pytesseract.tesseract_cmd = (
    r"C:\Program Files\Tesseract-OCR\tesseract.exe"
)


def normalize_text(value):
    """Normalize text before comparing document fields."""
    return re.sub(r"[^a-z0-9]", "", str(value).lower())


def load_document(file_bytes, filename):
    """Convert an uploaded PDF or image into OpenCV images."""

    images = []

    if filename.lower().endswith(".pdf"):
        pdf = pymupdf.open(stream=file_bytes, filetype="pdf")

        try:
            for page in pdf[:3]:
                pix = page.get_pixmap(
                    matrix=pymupdf.Matrix(2, 2),
                    alpha=False
                )

                image = np.frombuffer(
                    pix.samples,
                    dtype=np.uint8
                ).reshape(pix.height, pix.width, pix.n)

                image = cv2.cvtColor(
                    image,
                    cv2.COLOR_RGB2BGR
                )

                images.append(image)
        finally:
            pdf.close()

    else:
        array = np.frombuffer(file_bytes, np.uint8)
        image = cv2.imdecode(array, cv2.IMREAD_COLOR)

        if image is None:
            raise ValueError("Unable to read uploaded image.")

        images.append(image)

    if not images:
        raise ValueError("Document contains no readable pages.")

    return images


def assess_image_quality(image):
    """Check blur and contrast using OpenCV."""

    gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)

    blur_score = float(
        cv2.Laplacian(gray, cv2.CV_64F).var()
    )

    contrast_score = float(np.std(gray))

    issues = []

    if blur_score < 50:
        issues.append("POSSIBLY_BLURRY")

    if contrast_score < 35:
        issues.append("LOW_CONTRAST")

    return {
        "blur_score": round(blur_score, 2),
        "contrast_score": round(contrast_score, 2),
        "issues": issues,
        "quality_status": (
            "REVIEW_REQUIRED" if issues else "READABLE"
        )
    }


def preprocess_image(image):
    """Improve document readability before OCR."""

    gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)

    gray = cv2.resize(
        gray,
        None,
        fx=1.5,
        fy=1.5,
        interpolation=cv2.INTER_CUBIC
    )

    clahe = cv2.createCLAHE(
        clipLimit=2.0,
        tileGridSize=(8, 8)
    )

    return clahe.apply(gray)


def extract_text(image):
    """Extract printed and handwritten text using OCR."""

    processed = preprocess_image(image)

    text = pytesseract.image_to_string(
        processed,
        config="--oem 3 --psm 6"
    )

    data = pytesseract.image_to_data(
        processed,
        output_type=Output.DICT,
        config="--oem 3 --psm 6"
    )

    confidences = []

    for confidence in data["conf"]:
        try:
            value = float(confidence)
            if value >= 0:
                confidences.append(value)
        except (ValueError, TypeError):
            continue

    average_confidence = (
        round(sum(confidences) / len(confidences), 2)
        if confidences else 0
    )

    return text, average_confidence




def check_field(ocr_text, expected_value):
    """Compare expected details against OCR text using word-level fuzzy matching."""

    if not expected_value or not ocr_text:
        return "REVIEW_REQUIRED"

    expected_words = re.findall(
        r"[a-z0-9]+",
        expected_value.lower()
    )

    actual_words = re.findall(
        r"[a-z0-9]+",
        ocr_text.lower()
    )

    if not expected_words or not actual_words:
        return "REVIEW_REQUIRED"

    # Match each expected word to a different OCR word.
    available_words = actual_words.copy()
    scores = []

    for expected_word in expected_words:
        if not available_words:
            scores.append(0)
            continue

        best_word = max(
            available_words,
            key=lambda word: difflib.SequenceMatcher(
                None, expected_word, word
            ).ratio()
        )

        score = difflib.SequenceMatcher(
            None, expected_word, best_word
        ).ratio()

        scores.append(score)

        if score >= 0.65:
            available_words.remove(best_word)

    average_score = sum(scores) / len(scores)
    coverage = sum(score >= 0.80 for score in scores) / len(scores)

    if average_score >= 0.85 and coverage >= 0.80:
        return "MATCHED"

    if average_score >= 0.65 and coverage >= 0.50:
        return "REVIEW_REQUIRED"

    return "NOT_FOUND"


def verify_certificate(file_bytes, filename, expected_details=None):
    """
    Inspect an uploaded hostel certificate.

    expected_details can contain:
    student_name, college_name, hostel_name, room_number
    """

    expected_details = expected_details or {}

    images = load_document(file_bytes, filename)

    all_text = []
    page_quality = []
    ocr_confidences = []

    for image in images:
        quality = assess_image_quality(image)
        page_quality.append(quality)

        text, confidence = extract_text(image)
        ocr_confidences.append(confidence)

        all_text.append(text)

    extracted_text = "\n".join(all_text)

    # Check expected fields against OCR text.
    checks = {}

    for field in [
        "student_name",
        "college_name",
        "hostel_name",
        "room_number"
    ]:
        checks[field] = check_field(
            extracted_text,
            expected_details.get(field)
        )

    # Date and certificate heading checks.
    date_found = bool(
        re.search(
            r"\b\d{1,2}[/-]\d{1,2}[/-]\d{2,4}\b",
            extracted_text
        )
    )

    checks["certificate_date"] = (
        "EXTRACTED" if date_found else "REVIEW_REQUIRED"
    )

    checks["document_type"] = (
        "DETECTED"
        if "hostel" in extracted_text.lower()
        and "certificate" in extracted_text.lower()
        else "REVIEW_REQUIRED"
    )

    # Detect whether signature-related labels are visible.
    has_signature_labels = (
        "rector" in extracted_text.lower()
        and "principal" in extracted_text.lower()
    )

    checks["signature_labels"] = (
        "DETECTED" if has_signature_labels else "REVIEW_REQUIRED"
    )

    quality_issues = [
        issue
        for page in page_quality
        for issue in page["issues"]
    ]

    overall_quality = (
        "REVIEW_REQUIRED" if quality_issues else "READABLE"
    )

    # This service flags issues; it never approves a certificate.
    manual_review = (
        overall_quality == "REVIEW_REQUIRED"
        or any(
            status in [
                "REVIEW_REQUIRED",
                "NOT_FOUND"
            ]
            for status in checks.values()
        )
    )

    return {
        "document_type": "hostel_certificate",
        "total_pages": len(images),
        "extracted_text": extracted_text,
        "ocr_confidence": round(
    sum(ocr_confidences) / len(ocr_confidences), 2
) if ocr_confidences else 0,
        "page_quality": page_quality,
        "overall_quality": overall_quality,
        "checks": checks,
        "recommendation": (
            "MANUAL_REVIEW" if manual_review
            else "READY_FOR_ADMIN_REVIEW"
        ),
        "admin_decision_required": True
    }



def extract_handwritten_fields(image):
    """Extract SVIT certificate handwritten fields using multiple OCR modes."""

    height, width = image.shape[:2]

    regions = {
        "student_name": (0.53, 0.34, 0.98, 0.385),
        "branch": (0.43, 0.375, 0.76, 0.405),
        "room_number": (0.78, 0.395, 0.91, 0.425),
    }

    results = {}

    for field, (x1, y1, x2, y2) in regions.items():

        crop = image[
            int(y1 * height):int(y2 * height),
            int(x1 * width):int(x2 * width)
        ]

        if crop.size == 0:
            results[field] = []
            continue

        gray = cv2.cvtColor(crop, cv2.COLOR_BGR2GRAY)

        gray = cv2.resize(
            gray,
            None,
            fx=4,
            fy=4,
            interpolation=cv2.INTER_CUBIC
        )

        enhanced = cv2.createCLAHE(
            clipLimit=2.0,
            tileGridSize=(8, 8)
        ).apply(gray)

        _, threshold = cv2.threshold(
            enhanced,
            0,
            255,
            cv2.THRESH_BINARY + cv2.THRESH_OTSU
        )

        candidates = []

        for processed in [enhanced, threshold]:
            for psm in [7, 13]:
                text = pytesseract.image_to_string(
                    processed,
                    config=f"--oem 3 --psm {psm}"
                ).strip()

                if text:
                    candidates.append(text)

        results[field] = candidates

    return results


def save_debug_crops(image):
    """Save handwritten regions for visual inspection."""

    import os

    height, width = image.shape[:2]

    regions = {
        "student_name": (0.50, 0.33, 0.99, 0.37),
        "branch": (0.39, 0.37, 0.72, 0.40),
        "room_number": (0.73, 0.39, 0.91, 0.42),
    }

    os.makedirs("debug_crops", exist_ok=True)

    for field, (x1, y1, x2, y2) in regions.items():
        crop = image[
            int(y1 * height):int(y2 * height),
            int(x1 * width):int(x2 * width)
        ]

        crop = cv2.resize(
            crop,
            None,
            fx=3,
            fy=3,
            interpolation=cv2.INTER_CUBIC
        )

        cv2.imwrite(
            f"debug_crops/{field}.jpg",
            crop
        )

    return "Debug crops saved successfully."


def validate_fee_amounts(
    hostel_fee,
    mess_fee,
    tuition_fee=None,
    transaction_charge=0,
    total_amount=None
):
    """Validate mandatory hostel and mess fee requirements."""

    def parse_amount(value):
        if value is None or str(value).strip() == "":
            return None

        try:
            cleaned = str(value).replace(",", "").replace("₹", "").strip()
            return Decimal(cleaned)
        except (InvalidOperation, ValueError):
            return None

    hostel = parse_amount(hostel_fee)
    mess = parse_amount(mess_fee)
    tuition = parse_amount(tuition_fee)
    transaction = parse_amount(transaction_charge)
    total = parse_amount(total_amount)

    checks = {}

    # Hostel fee validation
    if hostel is None:
        checks["hostel_fee"] = "REVIEW_REQUIRED"
    elif hostel >= Decimal("10000"):
        checks["hostel_fee"] = "PASSED"
    else:
        checks["hostel_fee"] = "BELOW_MINIMUM"

    # Mess fee validation
    if mess is None:
        checks["mess_fee"] = "REVIEW_REQUIRED"
    elif mess >= Decimal("17000"):
        checks["mess_fee"] = "PASSED"
    else:
        checks["mess_fee"] = "BELOW_MINIMUM"

    # Verify total amount when all components are available
    if (
        tuition is not None
        and hostel is not None
        and mess is not None
        and transaction is not None
        and total is not None
    ):
        calculated_total = tuition + hostel + mess + transaction

        checks["total_amount"] = (
            "MATCHED"
            if calculated_total == total
            else "MISMATCH"
        )
    else:
        calculated_total = None
        checks["total_amount"] = "REVIEW_REQUIRED"

    mandatory_passed = (
        checks["hostel_fee"] == "PASSED"
        and checks["mess_fee"] == "PASSED"
        and checks["total_amount"] == "MATCHED"
    )

    return {
        "checks": checks,
        "calculated_total": (
            float(calculated_total)
            if calculated_total is not None else None
        ),
        "recommendation": (
            "READY_FOR_ADMIN_REVIEW"
            if mandatory_passed else "MANUAL_REVIEW"
        ),
        "admin_decision_required": True
    }


def extract_receipt_text(file_bytes, filename):
    """
    Extract text from a printed fee receipt.
    Prefer native PDF text; use OCR as fallback.
    """

    if filename.lower().endswith(".pdf"):
        pdf = pymupdf.open(
            stream=file_bytes,
            filetype="pdf"
        )

        try:
            pages_text = [
                page.get_text("text")
                for page in pdf[:3]
            ]
        finally:
            pdf.close()

        extracted_text = "\n".join(pages_text).strip()

        if extracted_text:
            return extracted_text, "PDF_TEXT"

        # Scanned PDF fallback
        images = load_document(file_bytes, filename)
        ocr_results = [
            extract_text(image)[0]
            for image in images
        ]

        return "\n".join(ocr_results), "OCR"

    # Image receipt
    images = load_document(file_bytes, filename)

    ocr_results = [
        extract_text(image)[0]
        for image in images
    ]

    return "\n".join(ocr_results), "OCR"



def extract_labeled_value(document_text, labels):
    """
    Extract values when labels and values are on
    the same line or on the following line.
    """

    lines = [
        line.strip()
        for line in document_text.splitlines()
        if line.strip()
    ]

    for index, line in enumerate(lines):

        for label in labels:

            pattern = (
                r"^\s*" + re.escape(label) +
                r"\s*[:\-]?\s*(.*?)\s*$"
            )

            match = re.search(
                pattern,
                line,
                re.IGNORECASE
            )

            if match:

                value = match.group(1).strip()

                if value:
                    return value

                # Value is on the next non-empty line.
                if index + 1 < len(lines):
                    return lines[index + 1]

    return None


def parse_fee_receipt(document_text):
    """
    Extract important fields from a printed SBI Collect receipt.
    Extraction is not proof of successful bank payment.
    """

    fields = {
        "student_name": extract_labeled_value(
            document_text,
            ["Name of student", "Student Name"]
        ),

      "college_name": (
    document_text.splitlines()[0].strip()
    if document_text.splitlines()
    else None
),
        "department": extract_labeled_value(
            document_text,
            ["Department", "Branch"]
        ),

        "class": extract_labeled_value(
            document_text,
            ["Class", "Current Class"]
        ),

       "academic_year": extract_labeled_value(
    document_text,
    ["Academic Year", "Acadamic Year", "Academic Session"]
),
        "mobile_number": extract_labeled_value(
            document_text,
            ["Mobile Number", "Mobile No", "Contact Number"]
        ),

        "email": extract_labeled_value(
            document_text,
            ["Email Id", "Email ID", "Email"]
        ),

        "reference_number": extract_labeled_value(
            document_text,
            ["SBCollect Reference Number", "Reference Number"]
        ),

        "tuition_fee": extract_labeled_value(
            document_text,
            ["TUTION FEE", "TUITION FEE"]
        ),

        "hostel_fee": extract_labeled_value(
            document_text,
            ["HOSTEL FEE"]
        ),

        "mess_fee": extract_labeled_value(
            document_text,
            ["MESS FEE"]
        ),

        "transaction_charge": extract_labeled_value(
            document_text,
            ["Transaction charge", "Transaction Charges"]
        ),

        "total_amount": extract_labeled_value(
            document_text,
            ["Total Amount (In Figures)", "Total Amount"]
        ),

        "payment_mode": extract_labeled_value(
            document_text,
            ["Payment Mode"]
        ),
    }

    return fields



def compare_identity_fields(extracted_fields, expected_details):
    """Compare receipt identity fields with trusted backend profile data."""

    results = {}

    # 1. Student name: allow minor OCR spelling differences.
    receipt_name = extracted_fields.get("student_name")
    expected_name = expected_details.get("student_name")

    if not receipt_name or not expected_name:
        results["student_name"] = "REVIEW_REQUIRED"
    else:
        actual = normalize_text(receipt_name)
        expected = normalize_text(expected_name)

        similarity = difflib.SequenceMatcher(
            None, actual, expected
        ).ratio()

        results["student_name"] = (
            "MATCHED" if similarity >= 0.85
            else "REVIEW_REQUIRED" if similarity >= 0.65
            else "MISMATCH"
        )

    # 2. Mobile number: compare digits only.
    receipt_phone = extracted_fields.get("mobile_number")
    expected_phone = expected_details.get("phone")

    if not receipt_phone or not expected_phone:
        results["phone"] = "REVIEW_REQUIRED"
    else:
        actual_digits = re.sub(r"\D", "", str(receipt_phone))
        expected_digits = re.sub(r"\D", "", str(expected_phone))

        # Allow an optional Indian country code.
        if actual_digits.startswith("91") and len(actual_digits) == 12:
            actual_digits = actual_digits[2:]

        if expected_digits.startswith("91") and len(expected_digits) == 12:
            expected_digits = expected_digits[2:]

        results["phone"] = (
            "MATCHED" if actual_digits == expected_digits
            else "MISMATCH"
        )

    # 3. Email: case-insensitive exact comparison.
    receipt_email = extracted_fields.get("email")
    expected_email = expected_details.get("email")

    if not receipt_email or not expected_email:
        results["email"] = "REVIEW_REQUIRED"
    else:
        actual_email = receipt_email.strip().lower()
        expected_email = expected_email.strip().lower()

        results["email"] = (
            "MATCHED" if actual_email == expected_email
            else "MISMATCH"
        )

    all_matched = all(
        status == "MATCHED"
        for status in results.values()
    )

    return {
        "checks": results,
        "all_matched": all_matched
    }
