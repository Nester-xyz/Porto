import LoginForm from "./loginForm";
import { useLogInContext } from "@/hooks/useLogInContext";
import { useToast } from "@/hooks/useToast";
import { describeSignInError } from "@/lib/auth/signInErrors";
import Home from "../Home/home";

const Login = () => {
  const { loggedIn, isLoading, signIn } = useLogInContext();
  const { toast } = useToast();

  const handleLogin = async (identifier: string) => {
    try {
      await signIn(identifier);
    } catch (err) {
      console.error("OAuth login error:", err);
      toast(describeSignInError(err));
    }
  };

  if (loggedIn) return <Home />;

  return <LoginForm onLogin={handleLogin} isLoading={isLoading} />;
};

export default Login;
