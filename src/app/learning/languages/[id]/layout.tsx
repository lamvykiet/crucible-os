import QuickLookup from "@/components/learning/QuickLookup";

/**
 * Khung chung của mọi màn trong một thứ tiếng. Hiện chỉ gắn ô tra nhanh (bôi đen
 * để tra) — tự tắt ở thứ tiếng không phải tiếng Anh.
 */
export default async function LanguageLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return (
    <>
      {children}
      <QuickLookup languageId={id} />
    </>
  );
}
