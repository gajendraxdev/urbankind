"use client";
import { MutationButton } from "./mutation";
export { AuthScreen as LoginForm } from "./auth-forms";
export function ConfirmButton({ slug }: { slug: string }) {
  return (
    <MutationButton path="/issues/confirm" body={{ slug }}>
      Confirm this issue
    </MutationButton>
  );
}
export function JoinButton({ slug }: { slug: string }) {
  return (
    <MutationButton path="/missions/join" body={{ slug }}>
      Count me in
    </MutationButton>
  );
}
