import { createSlice, PayloadAction } from '@reduxjs/toolkit';

interface AdminUiState {
  sidebarCollapsed: boolean;
  mobileNavOpen: boolean;
  theme: 'light' | 'dark';
}

const initialState: AdminUiState = {
  sidebarCollapsed: false,
  mobileNavOpen: false,
  theme: 'light',
};

const adminUiSlice = createSlice({
  name: 'adminUi',
  initialState,
  reducers: {
    toggleAdminSidebar(state) { state.sidebarCollapsed = !state.sidebarCollapsed; },
    setAdminTheme(state, action: PayloadAction<'light' | 'dark'>) { state.theme = action.payload; },
    setMobileNav(state, action: PayloadAction<boolean>) { state.mobileNavOpen = action.payload; },
  },
});

export const { toggleAdminSidebar, setAdminTheme, setMobileNav } = adminUiSlice.actions;
export default adminUiSlice.reducer;
