"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireRole } from "@/lib/auth/authorization";
import {
  AdminValidationError,
  createManagedUser,
  deleteManagedUser,
  issueTemporaryPassword,
  resetTotp,
  updateManagedUser,
} from "@/lib/auth/admin-service";

export type AdminActionState = {
  error?: string;
  message?: string;
  temporaryPassword?: string;
  signedOut?: boolean;
  createdUserId?: number;
  updatedUserId?: number;
};

export async function manageUserAction(
  _previous: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  const field = (name: string) => String(formData.get(name) ?? "");
  const operation = field("operation");
  const session = await requireRole(operation === "create-reader" ? ["User"] : ["Admin"]);

  try {
    let result: AdminActionState;
    if (operation === "create-reader" || operation === "create-user") {
      const user = await createManagedUser(
        field("name"), operation === "create-reader" ? Number(field("contactId")) : null,
      );
      revalidatePath("/users");
      if (operation === "create-reader") revalidatePath("/contacts");
      return {
        message: `${user.name} created. Share this temporary password through a trusted channel.`,
        temporaryPassword: user.temporaryPassword,
        createdUserId: user.id,
      };
    } else {
      const userId = Number(field("userId"));
      if (!Number.isSafeInteger(userId) || userId <= 0) {
        throw new AdminValidationError("Invalid user ID.");
      }
      if (operation === "update") {
        await updateManagedUser(userId, field("name"), field("role"), {
          allIcons: field("readerAllIcons") === "true",
          iconIds: formData.getAll("readerIconIds").map(Number),
        });
        if (field("role") === "User") revalidatePath("/contacts");
        result = { message: "Account updated.", updatedUserId: userId };
      } else if (operation === "delete") {
        await deleteManagedUser(userId, field("confirmation"));
        revalidatePath("/contacts");
        revalidatePath(`/users/${userId}`);
        revalidatePath("/users");
        redirect("/users");
      } else if (operation === "issue-password") {
        const temporaryPassword = await issueTemporaryPassword(userId);
        result = {
          message: "Temporary password issued. All sessions and setup challenges invalidated.",
          temporaryPassword,
          signedOut: userId === session.user.id,
        };
      } else if (operation === "reset-totp") {
        await resetTotp(userId);
        result = {
          message: "Authenticator reset. All sessions and setup challenges invalidated.",
          signedOut: userId === session.user.id,
        };
      } else {
        throw new AdminValidationError("Invalid account operation.");
      }
      if (!result.signedOut) revalidatePath(`/users/${userId}`);
    }
    // Re-rendering a protected page after self-reset would redirect before the
    // administrator could copy their one-time temporary password.
    if (!result.signedOut) revalidatePath("/users");
    return result;
  } catch (error) {
    if (error instanceof AdminValidationError) return { error: error.message };
    throw error;
  }
}
