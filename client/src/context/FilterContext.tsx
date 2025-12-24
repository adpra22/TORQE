import React, { createContext, useContext, useState, ReactNode, useCallback } from 'react';

export type EnvironmentFilter = "All" | "Production" | "Test";

interface FilterContextType {
  environmentFilter: EnvironmentFilter;
  setEnvironmentFilter: (filter: EnvironmentFilter) => void;
  searchQuery: string;
  setSearchQuery: (query: string) => void;
  // Helper to get API-compatible environment value
  getEnvironmentParam: () => string | undefined;
}

const FilterContext = createContext<FilterContextType | undefined>(undefined);

export function FilterProvider({ children }: { children: ReactNode }) {
  const [environmentFilter, setEnvironmentFilter] = useState<EnvironmentFilter>("All");
  const [searchQuery, setSearchQuery] = useState("");

  // Convert filter to API parameter value
  const getEnvironmentParam = useCallback(() => {
    if (environmentFilter === "Production") return "P";
    if (environmentFilter === "Test") return "T";
    return undefined; // "All" means no filter
  }, [environmentFilter]);

  return (
    <FilterContext.Provider
      value={{
        environmentFilter,
        setEnvironmentFilter,
        searchQuery,
        setSearchQuery,
        getEnvironmentParam,
      }}
    >
      {children}
    </FilterContext.Provider>
  );
}

export function useFilter() {
  const context = useContext(FilterContext);
  if (context === undefined) {
    throw new Error('useFilter must be used within a FilterProvider');
  }
  return context;
}
