import React, { createContext, useContext, useState, useEffect } from 'react';
import { isDemoMode } from '../config/appMode';

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // /.auth/me is an Azure Static Web Apps route that only exists once
    // deployed behind real SWA auth — in local/demo mode there's no such
    // route, so the fetch always 404s onto the SPA's index.html and fails
    // to parse as JSON. Skip it there; SidebarFooter shows a "Demo mode"
    // identity instead of a real signed-in user.
    if (isDemoMode()) {
      setUser(null);
      setLoading(false);
      return;
    }

    async function fetchUserInfo() {
      try {
        const response = await fetch('/.auth/me');
        const data = await response.json();
        
        if (data.clientPrincipal) {
          setUser({
            ...data.clientPrincipal,
            roles: data.clientPrincipal.userRoles || []
          });
        } else {
          setUser(null);
        }
      } catch (error) {
        console.error('Failed to fetch user info:', error);
        setUser(null);
      } finally {
        setLoading(false);
      }
    }

    fetchUserInfo();
  }, []);

  const login = (provider = 'github') => {
    window.location.href = `/.auth/login/${provider}`;
  };

  const logout = () => {
    window.location.href = '/.auth/logout';
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);