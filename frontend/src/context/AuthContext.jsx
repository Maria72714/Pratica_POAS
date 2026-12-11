import React, { createContext, useContext, useState, useEffect } from "react";
import {
  logoutUsuario as limparStorage,
  parseJsonSeguro,
} from "../services/api";

const AuthContext = createContext();

export function AuthProvider({ children }) {
  const [isLogged, setIsLogged] = useState(false);
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState(null);

  useEffect(() => {
    const token = localStorage.getItem("suap_access_token");
    const userData =
      localStorage.getItem("suap_user") || localStorage.getItem("usuario");

    if (token && userData) {
      const usuario = parseJsonSeguro(userData, null);
      if (usuario) {
        setUser(usuario);
        setIsLogged(true);
      }
    }

    setLoading(false);
  }, []);

  const setAuthenticatedUser = (userData) => {
    localStorage.setItem("usuario", JSON.stringify(userData));
    localStorage.setItem("suap_user", JSON.stringify(userData));
    setUser(userData);
    setIsLogged(true);
  };

  const logout = async () => {
    // Limpa o contexto antes da navegação para evitar que <Login> interprete
    // momentaneamente o usuário como autenticado e redirecione de volta.
    setUser(null);
    setIsLogged(false);

    await limparStorage();
  };

  return (
    <AuthContext.Provider
      value={{ isLogged, loading, user, setAuthenticatedUser, logout }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}
