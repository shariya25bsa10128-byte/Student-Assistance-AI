
from app.services.pdf_processor import extract_pdf_text


def test_pdf_extraction():
    pdf_path = input("Enter the full path of a PDF: ").strip().strip('"')

    pages = extract_pdf_text(pdf_path)

    print("\nPDF extraction successful!")
    print(f"Pages containing text: {len(pages)}")

    for page in pages[:3]:
        print(f"\n--- PAGE {page['page']} ---")
        print(page["text"][:500])


if __name__ == "__main__":
    test_pdf_extraction()
