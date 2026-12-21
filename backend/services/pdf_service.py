import base64
import io

from PIL import Image
from pypdf import PdfReader, PdfWriter
import qrcode
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.utils import ImageReader
from reportlab.pdfgen import canvas


def extract_text_from_pdf_stream(file_bytes):
    """
    ດຶງຂໍ້ຄວາມຈາກ PDF Stream
    """
    try:
        reader = PdfReader(io.BytesIO(file_bytes))
        text = ''
        for page in reader.pages:
            page_text = page.extract_text()
            if page_text:
                text += page_text + '\n'
        return text.strip()
    except Exception:
        return ''


def generate_qr_code_base64(data_url):
    """
    ສ້າງ QR Code ເປັນ Base64 string ສຳລັບສະແດງໃນໃບຢັ້ງຢືນ Digital Signature
    """
    img = qrcode.make(data_url)
    buffer = io.BytesIO()
    img.save(buffer, format='PNG')
    return base64.b64encode(buffer.getvalue()).decode('utf-8')


def _decode_data_url_to_png_buffer(data_url):
    """Decode a base64 image data URL into a seeked PNG BytesIO stream for ReportLab."""
    if not data_url or not isinstance(data_url, str):
        return None
    if ',' in data_url:
        _, encoded = data_url.split(',', 1)
    else:
        encoded = data_url
    raw_bytes = base64.b64decode(encoded)
    with Image.open(io.BytesIO(raw_bytes)) as img:
        out = io.BytesIO()
        img.save(out, format='PNG')
        out.seek(0)
        return out


def _append_source_document_pages(writer, orig_bytes):
    """Append pages from a PDF or image source document; skip cleanly for other file formats."""
    if not orig_bytes:
        return

    if orig_bytes.lstrip().startswith(b'%PDF-'):
        try:
            reader = PdfReader(io.BytesIO(orig_bytes))
            for page in reader.pages:
                writer.add_page(page)
            return
        except Exception:
            pass

    try:
        with Image.open(io.BytesIO(orig_bytes)) as img:
            img_buffer = io.BytesIO()
            img.save(img_buffer, format='PNG')
            img_buffer.seek(0)

        img_pdf_buffer = io.BytesIO()
        page_canvas = canvas.Canvas(img_pdf_buffer, pagesize=A4)
        page_width, page_height = A4
        margin = 36
        page_canvas.drawImage(
            ImageReader(img_buffer),
            margin,
            margin,
            width=page_width - (margin * 2),
            height=page_height - (margin * 2),
            preserveAspectRatio=True,
            anchor='c',
            mask='auto',
        )
        page_canvas.showPage()
        page_canvas.save()
        img_pdf_buffer.seek(0)
        img_reader = PdfReader(img_pdf_buffer)
        for page in img_reader.pages:
            writer.add_page(page)
    except Exception:
        # Non-PDF and non-image formats (e.g., DOCX/XLSX/TXT) still receive the Certificate page.
        return


def stamp_signature_on_pdf(doc_file, signature, verify_url=''):
    """
    Generate a PDF containing the source document (when PDF or image) followed by
    an Enterprise Certificate of Digital Signature page with signature, stamp, and QR code.
    """
    if hasattr(doc_file, 'seek'):
        doc_file.seek(0)
    orig_bytes = doc_file.read() if hasattr(doc_file, 'read') else doc_file
    if hasattr(doc_file, 'seek'):
        doc_file.seek(0)

    writer = PdfWriter()
    _append_source_document_pages(writer, orig_bytes)

    # Create Certificate of Authenticity appendix page with ReportLab
    cert_buffer = io.BytesIO()
    c = canvas.Canvas(cert_buffer, pagesize=A4)
    width, height = A4

    # Background Header Banner
    c.setFillColor(colors.HexColor("#1e293b"))
    c.rect(0, height - 90, width, 90, fill=1, stroke=0)

    # Header Title
    c.setFillColor(colors.white)
    c.setFont("Helvetica-Bold", 18)
    c.drawString(40, height - 45, "CERTIFICATE OF DIGITAL SIGNATURE")
    c.setFont("Helvetica", 10)
    c.setFillColor(colors.HexColor("#94a3b8"))
    c.drawString(40, height - 65, "Enterprise Document Management & Authenticity Audit Trail — DMS Pro")

    # Security Badge Box (Top Right)
    c.setStrokeColor(colors.HexColor("#10b981"))
    c.setFillColor(colors.HexColor("#064e3b"))
    c.roundRect(width - 160, height - 70, 120, 32, 6, fill=1, stroke=1)
    c.setFillColor(colors.HexColor("#34d399"))
    c.setFont("Helvetica-Bold", 10)
    c.drawCentredString(width - 100, height - 52, "SECURE & VERIFIED")

    # Document Information Box
    y = height - 125
    c.setStrokeColor(colors.HexColor("#e2e8f0"))
    c.setFillColor(colors.HexColor("#f8fafc"))
    c.roundRect(40, y - 85, width - 80, 85, 8, fill=1, stroke=1)

    c.setFillColor(colors.HexColor("#475569"))
    c.setFont("Helvetica-Bold", 10)
    c.drawString(55, y - 20, "DOCUMENT DETAILS")
    c.setFont("Helvetica", 9)
    c.setFillColor(colors.HexColor("#64748b"))
    c.drawString(55, y - 38, "Document Title:")
    c.drawString(55, y - 54, "Document Hash (SHA-256):")
    c.drawString(55, y - 70, "Certificate Identifier:")

    c.setFont("Helvetica-Bold", 9)
    c.setFillColor(colors.HexColor("#0f172a"))
    doc_title = signature.document.title if hasattr(signature, 'document') else 'Document'
    c.drawString(185, y - 38, str(doc_title)[:55])
    c.setFont("Helvetica", 8)
    c.drawString(185, y - 54, str(signature.document_hash))
    c.setFont("Helvetica-Bold", 9)
    c.setFillColor(colors.HexColor("#2563eb"))
    c.drawString(185, y - 70, str(signature.certificate_id))

    # Signer & Integrity Audit Information (y = 376.89..606.89 on A4)
    y = y - 110
    c.setStrokeColor(colors.HexColor("#e2e8f0"))
    c.setFillColor(colors.white)
    c.roundRect(40, y - 230, width - 80, 230, 8, fill=1, stroke=1)

    c.setFillColor(colors.HexColor("#475569"))
    c.setFont("Helvetica-Bold", 10)
    c.drawString(55, y - 25, "SIGNATURE & AUDIT TRAIL")

    # Signer fields
    signer_name = signature.signer.get_full_name() or signature.signer.username
    signer_email = signature.signer.email or 'N/A'
    signer_title = signature.signer_title or 'Authorized Signer'
    signed_date = signature.signed_at.strftime('%Y-%m-%d %H:%M:%S UTC') if signature.signed_at else 'N/A'
    ip_addr = signature.ip_address or 'Recorded on Server'

    c.setFont("Helvetica", 9)
    c.setFillColor(colors.HexColor("#64748b"))
    fields = [
        ("Signer Name:", signer_name),
        ("Signer Email:", signer_email),
        ("Position / Title:", signer_title),
        ("Signed Timestamp:", signed_date),
        ("Signer IP Address:", ip_addr),
        ("Signature Method:", f"{signature.get_signature_type_display() if hasattr(signature, 'get_signature_type_display') else signature.signature_type}"),
    ]
    cur_y = y - 50
    for label, val in fields:
        c.setFont("Helvetica", 9)
        c.setFillColor(colors.HexColor("#64748b"))
        c.drawString(55, cur_y, label)
        c.setFont("Helvetica-Bold", 9)
        c.setFillColor(colors.HexColor("#0f172a"))
        c.drawString(185, cur_y, str(val))
        cur_y -= 22

    # Draw Signature Image
    sig_img_box_x = width - 230
    sig_img_box_y = y - 130
    c.setStrokeColor(colors.HexColor("#cbd5e1"))
    c.setFillColor(colors.HexColor("#f1f5f9"))
    c.roundRect(sig_img_box_x, sig_img_box_y, 160, 85, 4, fill=1, stroke=1)
    c.setFillColor(colors.HexColor("#94a3b8"))
    c.setFont("Helvetica", 8)
    c.drawCentredString(sig_img_box_x + 80, sig_img_box_y + 8, "Signature Preview")

    if signature.signature_image_data and signature.signature_image_data.startswith('data:image'):
        try:
            sig_temp = _decode_data_url_to_png_buffer(signature.signature_image_data)
            if sig_temp is not None:
                c.drawImage(
                    ImageReader(sig_temp),
                    sig_img_box_x + 10,
                    sig_img_box_y + 20,
                    width=140,
                    height=60,
                    mask='auto',
                    preserveAspectRatio=True,
                )
        except Exception:
            c.drawCentredString(sig_img_box_x + 80, sig_img_box_y + 40, "[Digitally Signed]")

    # QR Code for Mobile Verification
    qr_x = width - 230
    qr_y = y - 220
    if verify_url:
        try:
            qr_img = qrcode.make(verify_url)
            qr_buf = io.BytesIO()
            qr_img.save(qr_buf, format='PNG')
            qr_buf.seek(0)
            c.drawImage(ImageReader(qr_buf), qr_x, qr_y, width=70, height=70)
            c.setFont("Helvetica", 7.5)
            c.setFillColor(colors.HexColor("#64748b"))
            c.drawString(qr_x + 76, qr_y + 45, "Scan QR code to")
            c.drawString(qr_x + 76, qr_y + 32, "verify document")
            c.drawString(qr_x + 76, qr_y + 19, "authenticity online")
        except Exception:
            pass

    # Dedicated OFFICIAL STAMP block placed cleanly below Signature & Audit Trail box (y=220..355)
    stamp_image_data = getattr(signature, 'stamp_image_data', '') or ''
    if stamp_image_data:
        stamp_box_bottom = 220
        stamp_box_height = 135
        c.setStrokeColor(colors.HexColor("#cbd5e1"))
        c.setFillColor(colors.HexColor("#f8fafc"))
        c.roundRect(40, stamp_box_bottom, width - 80, stamp_box_height, 8, fill=1, stroke=1)

        c.setFillColor(colors.HexColor("#475569"))
        c.setFont("Helvetica-Bold", 10)
        c.drawString(55, stamp_box_bottom + stamp_box_height - 22, "OFFICIAL STAMP")

        stamp_obj = getattr(signature, 'stamp', None)
        stamp_name = stamp_obj.name if stamp_obj else 'Official Organization Stamp'
        if stamp_obj:
            stamp_scope = (
                f"Department Stamp ({stamp_obj.department.name})"
                if stamp_obj.stamp_type == 'department' and stamp_obj.department
                else 'Company Stamp'
            )
        else:
            stamp_scope = 'Verified Organization Stamp'

        c.setFont("Helvetica", 9)
        c.setFillColor(colors.HexColor("#64748b"))
        c.drawString(55, stamp_box_bottom + 80, "Stamp Name:")
        c.drawString(55, stamp_box_bottom + 58, "Stamp Scope:")
        c.drawString(55, stamp_box_bottom + 36, "Status:")

        c.setFont("Helvetica-Bold", 9)
        c.setFillColor(colors.HexColor("#0f172a"))
        c.drawString(185, stamp_box_bottom + 80, str(stamp_name)[:42])
        c.setFont("Helvetica", 9)
        c.drawString(185, stamp_box_bottom + 58, str(stamp_scope)[:42])
        c.setFillColor(colors.HexColor("#059669"))
        c.setFont("Helvetica-Bold", 9)
        c.drawString(185, stamp_box_bottom + 36, "Verified Official Seal")

        stamp_preview_x = width - 210
        stamp_preview_y = stamp_box_bottom + 15
        c.setStrokeColor(colors.HexColor("#cbd5e1"))
        c.setFillColor(colors.white)
        c.roundRect(stamp_preview_x, stamp_preview_y, 140, 105, 4, fill=1, stroke=1)

        try:
            stamp_temp = _decode_data_url_to_png_buffer(stamp_image_data)
            if stamp_temp is not None:
                c.drawImage(
                    ImageReader(stamp_temp),
                    stamp_preview_x + 10,
                    stamp_preview_y + 10,
                    width=120,
                    height=85,
                    mask='auto',
                    preserveAspectRatio=True,
                )
        except Exception:
            c.setFillColor(colors.HexColor("#94a3b8"))
            c.setFont("Helvetica", 8)
            c.drawCentredString(stamp_preview_x + 70, stamp_preview_y + 50, "[Official Stamp]")

    # Legal / Compliance Disclaimer Footer (y=60 and below)
    c.setStrokeColor(colors.HexColor("#e2e8f0"))
    c.line(40, 60, width - 40, 60)
    c.setFont("Helvetica", 7.5)
    c.setFillColor(colors.HexColor("#94a3b8"))
    c.drawCentredString(width / 2, 45, "This digital signature audit trail complies with international electronic transaction and digital signature standards.")
    c.drawCentredString(width / 2, 32, "Any unauthorized alteration or tampering invalidates the cryptographic integrity of this document.")

    c.showPage()
    c.save()

    cert_buffer.seek(0)
    cert_reader = PdfReader(cert_buffer)
    writer.add_page(cert_reader.pages[0])

    output_stream = io.BytesIO()
    writer.write(output_stream)
    output_stream.seek(0)
    return output_stream.getvalue()

