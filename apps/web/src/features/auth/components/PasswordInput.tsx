"use client";
import type { InputHTMLAttributes } from "react";
import { Input } from "../../../ui/Input";
export function PasswordInput(
  props: Omit<InputHTMLAttributes<HTMLInputElement>, "type"> & {
    label: string;
  },
) {
  return <Input {...props} type="password" />;
}
