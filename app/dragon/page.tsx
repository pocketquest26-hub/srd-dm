import { redirect } from "next/navigation";

// The password is gone: the Dragon Character is now sold as Dragon Access, so this page goes straight to the creator.
export default function DragonPage() {
  redirect("/create?kind=dragon");
}
