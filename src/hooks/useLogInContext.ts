import { createContext, useContext } from "react";
import { LogInContextType } from "../types/login.type";

export const LogInContext = createContext<LogInContextType>({
  loggedIn: false,
  isLoading: true,
  setLoggedIn: () => {},
  signIn: async () => {},
  signOut: async () => {},
  agent: null,
  profile: null,
});

export const useLogInContext = () => {
  const context = useContext(LogInContext);
  if (!context) {
    throw new Error("useLogInContext must be used within a LogInProvider");
  }
  return context;
};
