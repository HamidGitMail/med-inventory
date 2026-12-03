"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { requireSession } from "@/lib/auth";
import {
  deleteItem as deleteItemProcedure,
  saveItem as saveItemProcedure,
} from "@/lib/procedures";
import { field, issuesToErrors, itemSchema } from "@/lib/validation";

export type FormState = {
  status: "idle" | "error";
  message?: string;
  errors?: Record<string, string[]>;
};

const idle: FormState = { status: "idle" };

export async function saveItem(
  _prev: FormState = idle,
  formData: FormData
): Promise<FormState> {
  const session = await requireSession();

  const parsed = itemSchema.safeParse({
    id: field(formData, "id") || undefined,
    name: field(formData, "name"),
    pack: field(formData, "pack"),
    location: field(formData, "location"),
    manufacturer: field(formData, "manufacturer"),
    description: field(formData, "description"),
    groupId: field(formData, "groupId"),
  });

  if (!parsed.success) {
    return {
      status: "error",
      message: "Please fix the fields below.",
      errors: issuesToErrors(parsed.error.issues),
    };
  }

  const input = parsed.data;
  const result = await saveItemProcedure({
    shopId: session.shopId,
    id: input.id,
    name: input.name,
    pack: input.pack,
    location: input.location,
    manufacturer: input.manufacturer,
    description: input.description,
    groupId: input.groupId,
  });

  if (!result.ok) {
    if (result.code === "duplicate_name") {
      return {
        status: "error",
        message: "An item with that name already exists.",
        errors: { name: ["An item with that name already exists."] },
      };
    }
    if (result.code === "not_found") {
      return { status: "error", message: "That item no longer exists." };
    }
    return { status: "error", message: "The item could not be saved." };
  }

  revalidatePath("/items");
  redirect(
    `/items?flash=${encodeURIComponent(input.id ? "Item updated" : "Item added")}`
  );
}

export async function deleteItem(id: string) {
  const session = await requireSession();
  await deleteItemProcedure(session.shopId, id);
  revalidatePath("/items");
  revalidatePath("/dashboard");
  redirect("/items?flash=Item%20deleted");
}
