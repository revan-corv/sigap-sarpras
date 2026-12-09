import { redirect } from "next/navigation";

export default function LokasiRedirectPage() {
  redirect("/dashboard/sarpras?tab=lokasi");
}
