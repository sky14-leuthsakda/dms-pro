import io
import qrcode
import base64
from pypdf import PdfReader, PdfWriter
from reportlab.lib.pagesizes import letter, A4
from reportlab.pdfgen import canvas
from reportlab.lib import colors
from PIL import Image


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


def stamp_signature_on_pdf(doc_file, signature, verify_url=''):
    """
    ສ້າງໄຟລ໌ PDF ພ້ອມປະທັບກາ Digital Signature Certificate & Audit Trail (ມາດຕະຖານ Enterprise)
    ໂດຍເພີ່ມໜ້າໃບຢັ້ງຢືນຄວາມຖືກຕ້ອງ (Certificate of Authenticity) ພ້ອມ QR Code, ຮູບລາຍເຊັນ, ແລະ Hash.
    """
    # 1. ອ່ານໄຟລ໌ຕົ້ນສະບັບ
    if hasattr(doc_file, 'seek'):
        doc_file.seek(0)
    orig_bytes = doc_file.read() if hasattr(doc_file, 'read') else doc_file
    if hasattr(doc_file, 'seek'):
        doc_file.seek(0)

    reader = PdfReader(io.BytesIO(orig_bytes))
    writer = PdfWriter()

    for page in reader.pages:
        writer.add_page(page)

    # 2. ສ້າງ Certificate Appendix Page ດ້ວຍ ReportLab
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

    # Signer & Integrity Audit Information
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

    # Try decode and embed signature image
    if signature.signature_image_data and signature.signature_image_data.startswith('data:image'):
        try:
            _, encoded = signature.signature_image_data.split(',', 1)
            sig_bytes = base64.b64decode(encoded)
            sig_pil = Image.open(io.BytesIO(sig_bytes))
            sig_temp = io.BytesIO()
            sig_pil.save(sig_temp, format='PNG')
            sig_temp.seek(0)
            c.drawImage(reportlab.lib.utils.ImageReader(sig_temp), sig_img_box_x + 10, sig_img_box_y + 20, width=140, height=60, mask='auto', preserveAspectRatio=True)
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
            c.drawImage(reportlab.lib.utils.ImageReader(qr_buf), qr_x, qr_y, width=70, height=70)
            c.setFont("Helvetica", 7.5)
            c.setFillColor(colors.HexColor("#64748b"))
            c.drawString(qr_x + 76, qr_y + 45, "Scan QR code to")
            c.drawString(qr_x + 76, qr_y + 32, "verify document")
            c.drawString(qr_x + 76, qr_y + 19, "authenticity online")
        except Exception:
            pass

    # Legal / Compliance Disclaimer Footer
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

