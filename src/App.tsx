import { useEffect, useState } from "react";
import Home from "./pages/Home";
import Course from "./pages/Course";
import Playground from "./pages/Playground";
import Practice from "./pages/Practice";
import { LessonPage } from "./components/course/LessonPage";

function useHashRoute(): [string, (to: string) => void] {
  const [hash, setHash] = useState(() => window.location.hash || "#/");
  useEffect(() => {
    const on = () => {
      setHash(window.location.hash || "#/");
      window.scrollTo(0, 0);
    };
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  return [hash, (to) => (window.location.hash = to)];
}

export default function App() {
  const [route, navigate] = useHashRoute();
  const lesson = /^#\/lesson\/([\w-]+)/.exec(route)?.[1];
  const page = lesson ? (
    <LessonPage lessonId={lesson} navigate={navigate} />
  ) : route.startsWith("#/learn") ? (
    <Course navigate={navigate} />
  ) : route.startsWith("#/practice") ? (
    <Practice />
  ) : route.startsWith("#/playground") ? (
    <Playground />
  ) : (
    <Home navigate={navigate} />
  );

  const isHome = !lesson && !["#/learn", "#/playground", "#/practice"].some((r) => route.startsWith(r));
  return (
    <div className="app">
      {!isHome && (
        <nav className="topbar">
          <a href="#/" className="brand">
            Rubics <span>Clue</span>
          </a>
          <a href="#/learn">Course</a>
          <a href="#/practice">Practice</a>
        </nav>
      )}
      {page}
      <footer className="footer">
        <a href="#/playground">Playground</a>
      </footer>
    </div>
  );
}
