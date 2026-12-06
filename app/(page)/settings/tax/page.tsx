import { redirect } from "next/navigation";

// The shop does not use tax: old links to tax settings go back to Settings
const page = () => {
  redirect("/settings");
};

export default page;
