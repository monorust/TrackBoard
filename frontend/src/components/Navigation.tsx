import React from "react";
import { Tabs, Tab, Box, AppBar, Toolbar, Typography } from "@mui/material";
import {
  CloudUpload,
  TableView,
  Assessment,
  Settings,
} from "@mui/icons-material";

export type TabValue = "upload" | "raw-data" | "report" | "config";

interface NavigationProps {
  currentTab: TabValue;
  onTabChange: (tab: TabValue) => void;
}

const Navigation: React.FC<NavigationProps> = ({ currentTab, onTabChange }) => {
  const handleChange = (_event: React.SyntheticEvent, newValue: TabValue) => {
    onTabChange(newValue);
  };

  return (
    <AppBar position="static" color="primary">
      <Box sx={{ borderBottom: 1, borderColor: "divider" }}>
        <Tabs
          value={currentTab}
          onChange={handleChange}
          variant="fullWidth"
          textColor="inherit"
          indicatorColor="secondary"
          sx={{
            "& .MuiTab-root": {
              color: "rgba(255, 255, 255, 0.7)",
              "&.Mui-selected": {
                color: "white",
              },
            },
          }}
        >
          <Tab
            label="Home"
            value="config"
            icon={<Settings />}
            iconPosition="start"
            sx={{ minHeight: 80 }}
          />
          <Tab
            label="Upload"
            value="upload"
            icon={<CloudUpload />}
            iconPosition="start"
            sx={{ minHeight: 80 }}
          />
          <Tab
            label="Raw Data"
            value="raw-data"
            icon={<TableView />}
            iconPosition="start"
            sx={{ minHeight: 80 }}
          />
          <Tab
            label="Report"
            value="report"
            icon={<Assessment />}
            iconPosition="start"
            sx={{ minHeight: 80 }}
          />
        </Tabs>
      </Box>
    </AppBar>
  );
};

export default Navigation;
