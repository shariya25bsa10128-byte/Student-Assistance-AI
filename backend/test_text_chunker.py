
from app.services.pdf_processor import extract_pdf_text
from app.services.text_chunker import chunk_text


def test_text_chunker():
    pdf_path = input("Enter the full path of a PDF: ").strip().strip('"')

    pages = extract_pdf_text(pdf_path)

    chunks = chunk_text(
        pages,
        chunk_size=1000,
        chunk_overlap=200
    )

    print("\nText chunking successful!")
    print(f"Total PDF pages: {len(pages)}")
    print(f"Total chunks created: {len(chunks)}")

    for chunk in chunks[:5]:
        print("\n------------------------------")
        print(f"Chunk ID: {chunk['chunk_id']}")
        print(f"Page: {chunk['metadata']['page']}")
        print(f"Characters: {len(chunk['text'])}")
        print(chunk["text"][:300])


if __name__ == "__main__":
    test_text_chunker()
