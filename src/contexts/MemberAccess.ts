import { createContext, useContext } from "react";

export const MemberAccess = createContext(false);
export const useMemberAccess = () => useContext(MemberAccess);
