"use client";

import { useActionState } from "react";
import { FieldArray } from "formik";
import { Plus, Save, Trash2, UserPlus } from "lucide-react";
import * as yup from "yup";

import { Button } from"@/components/ui/button";
import { AppForm, bind, bindCheck, fieldError, useServerForm } from"@/components/ui/app-form";
import { Field, Input, RequiredFieldsNote, Select } from"@/components/ui/form-controls";
import { PasswordPolicy } from"@/components/ui/password-policy";
import type { SimpleFormState } from"@/lib/form-state";
import { policyError } from"@/lib/password-policy";
import { createUser, updateUser } from"./actions";

export type ShopOption = { id: string; name: string; roles: { id: string; name: string }[] };
export type EditableUser = {
  id: string;
  login_name: string;
  display_name: string | null;
  is_active: boolean;
  assignments: { shopId: string; roleId: string }[];
};

type UserValues = {
  loginName: string;
  displayName: string;
  password: string;
  isActive: boolean;
  assignments: { shopId: string; roleId: string }[];
};

function schemaFor(isEdit: boolean) {
 return yup.object({
  loginName: yup.string().trim().required("Login name is required").max(60, "Login name is too long"),
  displayName: yup.string().max(120, "Display name is too long"),
  password: isEdit
    ? yup.string().test("policy", "", function (value) {
        if (!value) return true;
        const err = policyError(value, this.parent.loginName);
        return err ? this.createError({ message: err }) : true;
      })
    : yup.string().required("Password is required").test("policy", "", function (value) {
        if (!value) return true;
        const err = policyError(value, this.parent.loginName);
        return err ? this.createError({ message: err }) : true;
      }),
  isActive: yup.boolean(),
  assignments: yup.array().of(yup.object({
    shopId: yup.string().required("Select a shop"),
    roleId: yup.string().required("Select a role"),
  })).min(1, "Add at least one shop assignment"),
 });
}

export function UserForm({ shops, allowMultiple, user }: { shops: ShopOption[]; allowMultiple: boolean; user?: EditableUser }) {
 const isEdit = Boolean(user);
 const [state, formAction] = useActionState<SimpleFormState, FormData>(isEdit ? updateUser : createUser, { status: "idle" });
 const firstShop = shops[0];
 const form = useServerForm<UserValues>({
   initialValues: user ? {
     loginName: user.login_name,
     displayName: user.display_name ?? "",
     password: "",
     isActive: user.is_active,
     assignments: user.assignments,
   } : {
     loginName: "",
     displayName: "",
     password: "",
     isActive: true,
     assignments: firstShop ? [{ shopId: firstShop.id, roleId: firstShop.roles[0]?.id ?? "" }] : [],
   },
   validationSchema: schemaFor(isEdit),
   action: formAction,
   state,
   toFormData: (values) => {
     const fd = new FormData();
     if (user) fd.append("userId", user.id);
     fd.append("loginName", values.loginName);
     fd.append("displayName", values.displayName ?? "");
     fd.append("password", values.password);
     fd.append("isActive", values.isActive ? "true" : "false");
     for (const assignment of values.assignments) {
       fd.append("shopId", assignment.shopId);
       fd.append("roleId", assignment.roleId);
     }
     return fd;
   },
 });

 const assignmentError = (form.errors as Record<string, unknown>).assignments;

 return (
   <AppForm form={form} className="space-y-4">
     <RequiredFieldsNote />
     <Field label="Login name" htmlFor="loginName" error={fieldError(form, "loginName")} required>
       <Input {...bind(form, "loginName")} maxLength={60} autoComplete="off" />
     </Field>
     <Field label="Display name" htmlFor="displayName" error={fieldError(form, "displayName")}>
       <Input {...bind(form, "displayName")} maxLength={120} />
     </Field>
     <Field label="Password" htmlFor="password" error={fieldError(form, "password")} required={!isEdit} hint={isEdit ? "Leave blank to keep the current password" : undefined}>
       <Input {...bind(form, "password")} type="password" autoComplete="new-password" />
       <PasswordPolicy loginName={form.values.loginName} inputName="password" />
     </Field>

     <FieldArray name="assignments">
       {({ form: arrayForm, push, remove }) => (
         <div className="space-y-3" data-guide="user-assignments">
           <p className="text-xs font-semibold uppercase tracking-[.06em] text-[var(--text-muted)]">Shop assignments</p>
           {arrayForm.values.assignments.map((assignment: UserValues["assignments"][number], index: number) => {
             const shop = shops.find((s) => s.id === assignment.shopId);
             return (
               <div key={index} className="space-y-3 rounded-lg border border-[var(--border)] p-3">
                 <Field label={`Shop ${index + 1}`} htmlFor={`shopId-${index}`} required>
                   <Select
                     id={`shopId-${index}`}
                     name={`assignments[${index}].shopId`}
                     value={assignment.shopId}
                     disabled={!allowMultiple}
                     onChange={(event) => {
                       arrayForm.handleChange(event);
                       const selected = shops.find((s) => s.id === event.target.value);
                       arrayForm.setFieldValue(`assignments[${index}].roleId`, selected?.roles[0]?.id ?? "");
                     }}
                     onBlur={arrayForm.handleBlur}
                   >
                     {shops.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                   </Select>
                 </Field>
                 <Field label={`Role in ${shop?.name ?? "shop"}`} htmlFor={`roleId-${index}`} required>
                   <Select
                     id={`roleId-${index}`}
                     name={`assignments[${index}].roleId`}
                     value={assignment.roleId}
                     onChange={arrayForm.handleChange}
                     onBlur={arrayForm.handleBlur}
                   >
                     <option value="">Select a role...</option>
                     {shop?.roles.map((role) => <option key={role.id} value={role.id}>{role.name}</option>)}
                   </Select>
                 </Field>
                 {allowMultiple && arrayForm.values.assignments.length > 1 ? (
                   <Button type="button" variant="ghost" onClick={() => remove(index)}>
                     <Trash2 size={14} /> Remove assignment
                   </Button>
                 ) : null}
               </div>
             );
           })}
           {typeof assignmentError === "string" ? <p className="text-xs font-medium text-[var(--color-danger)]">{assignmentError}</p> : null}
           {allowMultiple ? (
             <Button
               type="button"
               variant="outline"
               onClick={() => push({ shopId: firstShop.id, roleId: firstShop.roles[0]?.id ?? "" })}
               disabled={!firstShop}
             >
               <Plus size={14} /> Add another shop
             </Button>
           ) : null}
         </div>
       )}
     </FieldArray>

     {isEdit ? (
       <label className="flex items-center gap-2 text-[13px] font-medium text-[var(--text)]">
         <input type="checkbox" {...bindCheck(form, "isActive")} className="rounded border-[var(--border)]" />
         Active (user can sign in)
       </label>
     ) : null}

     {state.status === "error" && state.message ? (
       <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm font-medium text-rose-700">{state.message}</p>
     ) : null}
     <Button type="submit" disabled={form.isSubmitting || !form.isValid || shops.length === 0}>
       {isEdit ? <Save size={16} /> : <UserPlus size={16} />}
       {form.isSubmitting ? (isEdit ? "Saving..." : "Creating...") : (isEdit ? "Save changes" : "Create user")}
     </Button>
   </AppForm>
 );
}
