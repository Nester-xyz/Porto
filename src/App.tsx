import Login from "./components/pages/login/Login";
import { LogInProvider } from "./hooks/LogInContext";
import AppHeader from "./components/AppHeader";
import { ToasterProvider } from "./components/Toaster";

const App: React.FC = () => {
  return (
    <ToasterProvider>
      <LogInProvider>
        <div className="mx-auto flex min-h-screen w-full max-w-[500px] flex-col gap-5 px-7 pt-5 pb-6">
          <AppHeader />
          <main className="flex flex-1 flex-col">
            <Login />
          </main>
        </div>
      </LogInProvider>
    </ToasterProvider>
  );
};

export default App;
