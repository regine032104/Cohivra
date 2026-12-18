import { useNavigate, useSearchParams } from "react-router-dom";
import { useEffect } from "react";
import { LoginScreen, safePath, useAuth } from "@/components/auth";

export default function LoginPage() {
  const { account } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const next = safePath(params.get("next"));
  // Someone who is already signed in has nothing to do here.
  useEffect(() => { if (account) navigate(next, { replace: true }); }, [account, next, navigate]);
  if (account === undefined || account) return <p role="status" className="p-8 text-center text-sm text-muted">One moment…</p>;
  return <LoginScreen next={next} />;
}
