
import "./App.css";
import "./redesign.css";
import { useState, useEffect } from "react";
import { ThemeContext } from "./context/ThemeContext";
import { Routes, Route } from "react-router-dom";

import Navbar from "./components/navBar";
import User from "./components/User";
import Features from "./components/Features";
import HowItWorks from "./components/howItWorks";
import CallToAction from "./components/callToAction";
import Footer from "./components/Footer";

import Login from "./pages/Login";
import Register from "./pages/Register";
import Dashboard from "./pages/Dashboard";
import Profile from "./pages/Profile";
import Discover from "./pages/Discover";
import Requests from "./pages/Requests";
import Sessions from "./pages/Sessions";
import SessionDetails from "./pages/SessionDetails";
import Reviews from "./pages/Reviews";
import TeacherReviews from "./pages/TeacherReviews";
import WriteReview from "./pages/WriteReview";
import Settings from "./pages/Settings";
import MySkills from "./pages/MySkills";
import LearningRoom from "./pages/LearningRoom";
import Chat from "./pages/Chat";
import Messages from "./pages/Messages";
import Communities from "./pages/Communities";
import Roadmaps from "./pages/Roadmaps";
import Assessments from "./pages/Assessments";
import Rewards from "./pages/Rewards";

// Shared theme context


function Home() {
  return (
    <div className="app">
      <Navbar />
      <main>
        <User />
        <Features />
        <HowItWorks />
        <CallToAction />
      </main>
      <Footer />
    </div>
  );
}

function App() {
  const [theme, setTheme] = useState(() => {
    return (
      localStorage.getItem("skillora-theme") ||
      localStorage.getItem("skillswap-theme") ||
      "light"
    );
  });

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    localStorage.setItem("skillora-theme", theme);
    localStorage.setItem("skillswap-theme", theme);
  }, [theme]);

  const toggleTheme = () => {
    setTheme((currentTheme) =>
      currentTheme === "light" ? "dark" : "light"
    );
  };

  return (
    <ThemeContext.Provider value={{ theme, setTheme, toggleTheme }}>
      <div className="app-shell">

        {/* Global square theme button.
            Dashboard keeps its existing square button for now. */}
        
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/profile" element={<Profile />} />
          <Route path="/discover" element={<Discover />} />
          <Route path="/requests" element={<Requests />} />
          <Route path="/sessions" element={<Sessions />} />
          <Route path="/session-details" element={<SessionDetails />} />
          <Route path="/learning-room/:sessionId" element={<LearningRoom />} />
          <Route path="/reviews" element={<Reviews />} />
          <Route path="/teacher-reviews" element={<TeacherReviews />} />
          <Route path="/write-review" element={<WriteReview />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="/my-skills" element={<MySkills />} />
          <Route path="/chat" element={<Chat />} />
          <Route path="/messages" element={<Messages />} />
          <Route path="/communities" element={<Communities />} />
          <Route path="/roadmaps" element={<Roadmaps />} />
          <Route path="/assessments" element={<Assessments />} />
          <Route path="/rewards" element={<Rewards />} />
        </Routes>
      </div>
    </ThemeContext.Provider>
  );
}

export default App;
