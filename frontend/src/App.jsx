import { Routes, Route } from "react-router-dom";
import Layout from "./components/Layout.jsx";
import Home from "./pages/Home.jsx";
import About from "./pages/About.jsx";
import HowItWorks from "./pages/HowItWorks.jsx";
import ModelInfo from "./pages/ModelInfo.jsx";
import RiskAssessment from "./pages/RiskAssessment.jsx";
import PredictionResult from "./pages/PredictionResult.jsx";
import Dashboard from "./pages/Dashboard.jsx";
import ContactDisclaimer from "./pages/ContactDisclaimer.jsx";
import Dataset from "./pages/Dataset.jsx";
import DatasetExplore from "./pages/DatasetExplore.jsx";
import ProfileCompare from "./pages/ProfileCompare.jsx";

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Home />} />
        <Route path="assessment" element={<RiskAssessment />} />
        <Route path="result" element={<PredictionResult />} />
        <Route path="about" element={<About />} />
        <Route path="how-it-works" element={<HowItWorks />} />
        <Route path="model-info" element={<ModelInfo />} />
        <Route path="dashboard" element={<Dashboard />} />
        <Route path="contact" element={<ContactDisclaimer />} />
        <Route path="dataset" element={<Dataset />} />
        <Route path="dataset/explore" element={<DatasetExplore />} />
        <Route path="compare" element={<ProfileCompare />} />
        <Route path="*" element={<Home />} />
      </Route>
    </Routes>
  );
}
