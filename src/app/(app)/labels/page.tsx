import { redirect } from "next/navigation";

// Labels moved to a Settings tab; keep old links and bookmarks working.
export default function LabelsPage() {
  redirect("/settings?tab=labels");
}
