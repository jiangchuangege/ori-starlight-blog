"use client";

import { useEffect, useState } from "react";

export function Typewriter({ words }: { words: string[] }) {
  const [word, setWord] = useState(0);
  const [length, setLength] = useState(0);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    const text = words[word] || "";
    const finished = length === text.length;
    const timer = setTimeout(() => {
      if (!deleting && !finished) setLength((value) => value + 1);
      else if (!deleting && finished) setDeleting(true);
      else if (deleting && length > 0) setLength((value) => value - 1);
      else {
        setDeleting(false);
        setWord((value) => (value + 1) % words.length);
      }
    }, deleting ? 45 : finished ? 2100 : 105);
    return () => clearTimeout(timer);
  }, [deleting, length, word, words]);

  return <span className="text-white/85">{words[word]?.slice(0, length)}<span className="ml-1 inline-block h-[1em] w-[2px] animate-pulse bg-cyan-200 align-middle" /></span>;
}
