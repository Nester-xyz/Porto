import { useState } from "react";
import { initialShareableData } from "@/lib/constant";
import RenderStep1 from "./render1/render1";
import { shareableData } from "@/types/render";
import RenderStep2 from "./render2/render2";
import RenderStep3 from "./render3";

// Each step draws its own place on the route (see RouteStepper).
const Home = () => {
  const [currentStep, setCurrentStep] = useState<number>(1);
  const [shareableData, setShareableData] =
    useState<shareableData>(initialShareableData);

  if (currentStep === 1) {
    return (
      <RenderStep1
        onAnalysisComplete={setShareableData}
        setCurrentStep={setCurrentStep}
      />
    );
  }
  if (currentStep === 2) {
    return (
      <RenderStep2
        shareableData={shareableData}
        setShareableData={setShareableData}
        setCurrentStep={setCurrentStep}
      />
    );
  }
  return (
    <RenderStep3 shareableData={shareableData} setCurrentStep={setCurrentStep} />
  );
};

export default Home;
