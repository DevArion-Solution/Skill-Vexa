"use client";

import { useEffect, useState } from "react";
import { apiRequest, reportApiError } from "@/lib/api";

const EMPTY_USER = {
  id: null,
  name: "Learner",
  email: "",
  role: "student",
  avatarUrl: null,
  initials: "L",
  level: 1,
  maxLevel: 10,
  xp: 0,
  xpGoal: 60,
  coins: 0,
};

function withInitials(user) {
  const initials = user.name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || "")
    .join("") || "L";
  return { ...EMPTY_USER, ...user, initials };
}

export default function useCurrentUser() {
  const [user, setUser] = useState(EMPTY_USER);

  useEffect(() => {
    let active = true;
    function update(event) {
      if (event.detail && active) setUser(withInitials(event.detail));
    }
    window.addEventListener("skillvexa:user-updated", update);
    apiRequest("/api/auth/me")
      .then(({ user: current }) => {
        if (active) setUser(withInitials(current));
      })
      .catch((error) => {
        if (active && error.status !== 401) reportApiError(error);
      });
    return () => {
      active = false;
      window.removeEventListener("skillvexa:user-updated", update);
    };
  }, []);

  return user;
}
