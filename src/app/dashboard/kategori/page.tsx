import { redirect } from "next/navigation";

export default function KategoriRedirectPage() {
  redirect("/dashboard/sarpras?tab=kategori");
}
