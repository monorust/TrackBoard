import React, { useMemo, useCallback, useState } from "react";
import {
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TableSortLabel,
  Paper,
  TextField,
  Box,
  Typography,
  TablePagination,
  Chip,
  IconButton,
  Tooltip,
  Button,
  Menu,
  MenuItem,
  FormControlLabel,
  Checkbox,
  Divider,
} from "@mui/material";
import {
  Clear as ClearIcon,
  FilterList as FilterIcon,
  ViewColumn as ViewColumnIcon,
  Comment as CommentIcon,
  ArrowDropDown as ArrowDropDownIcon,
} from "@mui/icons-material";
import { ReportData, ParameterConfig, DeviceMapping } from "../types";
import CommentModal from "./CommentModal";

interface ReportColumn {
  id: keyof ReportData;
  label: string;
  minWidth?: number;
  align?: "right" | "left" | "center";
  format?: (value: any) => string | number;
  sortable?: boolean;
  filterable?: boolean;
  colorCoded?: boolean;
}

interface SortConfig {
  key: keyof ReportData;
  direction: "asc" | "desc";
}

interface ReportTableProps {
  data: ReportData[];
  parameterConfig: ParameterConfig;
  deviceMapping?: DeviceMapping;
  title?: string;
  searchable?: boolean;
  paginated?: boolean;
  defaultRowsPerPage?: number;
  maxHeight?: number | string;
  emptyMessage?: string;
  loading?: boolean;
  onSaveComment?: (rowIndex: number, comment: string) => Promise<void>;
}

// Define the report columns with their display properties
const REPORT_COLUMNS: ReportColumn[] = [
  { id: "TagID", label: "Tag ID", minWidth: 120, align: "center" },
  { id: "DeviceID", label: "Device ID", minWidth: 120, align: "center" },
  { id: "Date", label: "Date", minWidth: 120, align: "center" },
  { id: "LocationCell", label: "Location Cell", minWidth: 170, align: "center" },
  { id: "Shift", label: "Shift", minWidth: 170, align: "center" },
  {
    id: "EventRate",
    label: "Event Rate",
    minWidth: 120,
    align: "center",
    format: (value) => Number(value).toFixed(2),
    sortable: true,
    colorCoded: true,
  },
  {
    id: "SightingRate",
    label: "Sighting Rate",
    minWidth: 170,
    align: "center",
    format: (value) => Number(value).toFixed(2),
    sortable: true,
    colorCoded: true,
  },
  {
    id: "AvgSensorRecUWB",
    label: "Avg # Rec UWB",
    minWidth: 190,
    align: "center",
    format: (value) => Number(value).toFixed(2),
    sortable: true,
    colorCoded: true,
  },
  {
    id: "AvgAOA",
    label: "Avg AOA",
    minWidth: 120,
    align: "center",
    format: (value) => Number(value).toFixed(2),
    sortable: true,
    colorCoded: true,
  },
  {
    id: "AvgTDOA",
    label: "Avg TDOA",
    minWidth: 120,
    align: "center",
    format: (value) => Number(value).toFixed(2),
    sortable: true,
    colorCoded: true,
  },
  {
    id: "Outages",
    label: "Outages",
    minWidth: 120,
    align: "center",
    sortable: true,
    filterable: true,
    colorCoded: true,
  },
  {
    id: "GreaterThan5Secs",
    label: "> 5 secs",
    minWidth: 120,
    align: "center",
    sortable: true,
    colorCoded: true,
  },
  {
    id: "GreaterThan10Secs",
    label: "> 10 secs",
    minWidth: 120,
    align: "center",
    sortable: true,
    colorCoded: true,
  },
  {
    id: "JumpsInX",
    label: "Jumps in X",
    minWidth: 160,
    align: "center",
    sortable: true,
    filterable: true,
    colorCoded: true,
  },
  {
    id: "GreaterThan3mInX",
    label: "> 3m in x",
    minWidth: 120,
    align: "center",
    sortable: true,
    colorCoded: true,
  },
  {
    id: "GreaterThan5mInX",
    label: "> 5m in x",
    minWidth: 120,
    align: "center",
    sortable: true,
    colorCoded: true,
  },
  {
    id: "JumpsInY",
    label: "Jumps in Y",
    minWidth: 160,
    align: "center",
    sortable: true,
    filterable: true,
    colorCoded: true,
  },
  {
    id: "GreaterThan3mInY",
    label: "> 3m in y",
    minWidth: 120,
    align: "center",
    sortable: true,
    colorCoded: true,
  },
  {
    id: "GreaterThan5mInY",
    label: "> 5m in y",
    minWidth: 120,
    align: "center",
    sortable: true,
    colorCoded: true,
  },
  {
    id: "JumpsBackAndForth",
    label: "Jumps back&forth",
    minWidth: 210,
    align: "center",
    sortable: true,
    colorCoded: true,
  },
  {
    id: "TagShutdowns",
    label: "Tag Shutdowns",
    minWidth: 190,
    align: "center",
    sortable: true,
    colorCoded: true,
  },
  {
    id: "comment" as keyof ReportData,
    label: "Comments",
    minWidth: 300,
    align: "left",
    sortable: true,
    filterable: true,
  },
];

const ReportTable: React.FC<ReportTableProps> = ({
  data,
  parameterConfig,
  title,
  searchable = false,
  paginated = true,
  defaultRowsPerPage = 30,
  emptyMessage = "No report data available",
  loading = false,
  onSaveComment,
}) => {
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(defaultRowsPerPage);
  const [searchTerm, setSearchTerm] = useState("");
  const [sortConfigs, setSortConfigs] = useState<SortConfig[]>([]);
  const [columnFilters, setColumnFilters] = useState<Record<string, string>>(
    {}
  );
  const [dropdownFilters, setDropdownFilters] = useState<Record<string, string[]>>({});
  const [filterMenuAnchors, setFilterMenuAnchors] = useState<Record<string, HTMLElement | null>>({});
  const [columnVisibility, setColumnVisibility] = useState<Record<string, boolean>>({});
  const [columnMenuAnchor, setColumnMenuAnchor] = useState<null | HTMLElement>(null);
  const [commentModalOpen, setCommentModalOpen] = useState(false);
  const [selectedRow, setSelectedRow] = useState<ReportData | null>(null);
  const [selectedRowIndex, setSelectedRowIndex] = useState<number>(-1);

  // Initialize column visibility - all columns visible by default
  const initialColumnVisibility = useMemo(() => {
    const visibility: Record<string, boolean> = {};
    REPORT_COLUMNS.forEach(column => {
      visibility[String(column.id)] = true;
    });
    return visibility;
  }, []);

  // Set initial visibility if not already set
  React.useEffect(() => {
    if (Object.keys(columnVisibility).length === 0) {
      setColumnVisibility(initialColumnVisibility);
    }
  }, [initialColumnVisibility, columnVisibility]);

  // Get visible columns
  const visibleColumns = useMemo(() => {
    return REPORT_COLUMNS.filter(column =>
      columnVisibility[String(column.id)] !== false
    );
  }, [columnVisibility]);

  // Get cell color based on parameter configuration and value
  const getCellColor = useCallback(
    (
      columnId: keyof ReportData,
      value: any
    ): { backgroundColor?: string; color?: string } => {
      const column = REPORT_COLUMNS.find((col) => col.id === columnId);
      if (!column?.colorCoded) return {};

      // Handle OK/NOK columns directly
      if (
        columnId === "Outages" ||
        columnId === "JumpsInX" ||
        columnId === "JumpsInY"
      ) {
        if (value === "OK") {
          return { backgroundColor: "#c8e6c9", color: "#2e7d32" }; // Light green background, dark green text
        } else if (value === "NOK") {
          return { backgroundColor: "#ffcdd2", color: "#c62828" }; // Light red background, dark red text
        }
        return {};
      }

      // Handle numeric columns with universal thresholds
      const threshold = parameterConfig.defaultValues[columnId];

      if (threshold === undefined || typeof value !== "number") return {};

      // Define columns where higher values are better
      const higherIsBetterColumns = [
        "AvgSensorRecUWB",
        "AvgAOA",
        "AvgTDOA",
        "EventRate",
        "SightingRate",
      ];

      // Apply color coding based on threshold comparison
      const isHigherBetter = higherIsBetterColumns.includes(columnId);

      if (isHigherBetter) {
        // For "higher is better" columns: green if value >= threshold
        if (value >= threshold) {
          return { backgroundColor: "#c8e6c9", color: "#2e7d32" }; // Light green background, dark green text
        } else {
          return { backgroundColor: "#ffcdd2", color: "#c62828" }; // Light red background, dark red text
        }
      } else {
        // For "lower is better" columns: green if value <= threshold
        if (value <= threshold) {
          return { backgroundColor: "#c8e6c9", color: "#2e7d32" }; // Light green background, dark green text
        } else {
          return { backgroundColor: "#ffcdd2", color: "#c62828" }; // Light red background, dark red text
        }
      }
    },
    [parameterConfig]
  );

  // Get unique values for each column (for dropdown filters)
  const columnUniqueValues = useMemo(() => {
    const uniqueValues: Record<string, string[]> = {};
    
    REPORT_COLUMNS.forEach(column => {
      if (column.filterable !== false) {
        const values = data.map(row => {
          const value = row[column.id];
          return column.format ? String(column.format(value)) : String(value);
        });
        
        const unique = Array.from(new Set(values))
          .filter(value => value !== null && value !== undefined && value !== '')
          .sort();
        
        uniqueValues[String(column.id)] = unique;
      }
    });
    
    return uniqueValues;
  }, [data]);

  // Filter data based on search term and column filters
  const filteredData = useMemo(() => {
    let filtered = data;

    // Global search
    if (searchTerm) {
      const searchLower = searchTerm.toLowerCase();
      filtered = filtered.filter((row) =>
        Object.values(row).some((value) =>
          String(value).toLowerCase().includes(searchLower)
        )
      );
    }

    // Column-specific text filters
    Object.entries(columnFilters).forEach(([columnId, filterValue]) => {
      if (filterValue) {
        const filterLower = filterValue.toLowerCase();
        filtered = filtered.filter((row) =>
          String(row[columnId as keyof ReportData])
            .toLowerCase()
            .includes(filterLower)
        );
      }
    });

    // Dropdown filters
    Object.entries(dropdownFilters).forEach(([columnId, selectedValues]) => {
      if (selectedValues.length > 0) {
        const column = REPORT_COLUMNS.find(col => String(col.id) === columnId);
        filtered = filtered.filter((row) => {
          const value = row[columnId as keyof ReportData];
          const displayValue = column?.format ? String(column.format(value)) : String(value);
          return selectedValues.includes(displayValue);
        });
      }
    });

    return filtered;
  }, [data, searchTerm, columnFilters, dropdownFilters]);

  // Sort data based on multiple sort configurations
  const sortedData = useMemo(() => {
    if (sortConfigs.length === 0) return filteredData;

    return [...filteredData].sort((a, b) => {
      for (const { key, direction } of sortConfigs) {
        const aValue = a[key];
        const bValue = b[key];

        let comparison = 0;

        // Handle different data types
        if (typeof aValue === "number" && typeof bValue === "number") {
          comparison = aValue - bValue;
        } else if (typeof aValue === "string" && typeof bValue === "string") {
          // Try to parse as dates first
          const aDate = new Date(aValue);
          const bDate = new Date(bValue);
          if (!isNaN(aDate.getTime()) && !isNaN(bDate.getTime())) {
            comparison = aDate.getTime() - bDate.getTime();
          } else {
            comparison = aValue.localeCompare(bValue);
          }
        } else {
          comparison = String(aValue).localeCompare(String(bValue));
        }

        if (comparison !== 0) {
          return direction === "asc" ? comparison : -comparison;
        }
      }
      return 0;
    });
  }, [filteredData, sortConfigs]);

  // Paginate data
  const displayData = paginated
    ? sortedData.slice(page * rowsPerPage, page * rowsPerPage + rowsPerPage)
    : sortedData;

  // Handle sorting
  const handleSort = useCallback((columnId: keyof ReportData) => {
    setSortConfigs((prevConfigs) => {
      const existingIndex = prevConfigs.findIndex(
        (config) => config.key === columnId
      );

      if (existingIndex >= 0) {
        const existingConfig = prevConfigs[existingIndex];
        const newConfigs = [...prevConfigs];

        if (existingConfig.direction === "asc") {
          // Change to descending
          newConfigs[existingIndex] = { key: columnId, direction: "desc" };
        } else {
          // Remove this sort config
          newConfigs.splice(existingIndex, 1);
        }

        return newConfigs;
      } else {
        // Add new sort config
        return [...prevConfigs, { key: columnId, direction: "asc" }];
      }
    });
  }, []);

  // Handle pagination
  const handleChangePage = useCallback((_: unknown, newPage: number) => {
    setPage(newPage);
  }, []);

  const handleChangeRowsPerPage = useCallback(
    (event: React.ChangeEvent<HTMLInputElement>) => {
      setRowsPerPage(parseInt(event.target.value, 10));
      setPage(0);
    },
    []
  );

  // Handle column filter
  const handleColumnFilter = useCallback((columnId: string, value: string) => {
    setColumnFilters((prev) => ({
      ...prev,
      [columnId]: value,
    }));
    setPage(0); // Reset to first page when filtering
  }, []);

  // Handle dropdown filter menu
  const handleFilterMenuOpen = useCallback((event: React.MouseEvent<HTMLElement>, columnId: string) => {
    event.stopPropagation();
    setFilterMenuAnchors(prev => ({
      ...prev,
      [columnId]: event.currentTarget
    }));
  }, []);

  const handleFilterMenuClose = useCallback((columnId: string) => {
    setFilterMenuAnchors(prev => ({
      ...prev,
      [columnId]: null
    }));
  }, []);

  // Handle dropdown filter selection
  const handleDropdownFilterToggle = useCallback((columnId: string, value: string) => {
    setDropdownFilters(prev => {
      const currentFilters = prev[columnId] || [];
      const newFilters = currentFilters.includes(value)
        ? currentFilters.filter(v => v !== value)
        : [...currentFilters, value];
      
      return {
        ...prev,
        [columnId]: newFilters
      };
    });
    setPage(0);
  }, []);

  // Clear dropdown filter for column
  const clearDropdownFilter = useCallback((columnId: string) => {
    setDropdownFilters(prev => ({
      ...prev,
      [columnId]: []
    }));
    setPage(0);
  }, []);

  // Select all values for dropdown filter
  const selectAllDropdownFilter = useCallback((columnId: string) => {
    setDropdownFilters(prev => ({
      ...prev,
      [columnId]: columnUniqueValues[columnId] || []
    }));
    setPage(0);
  }, [columnUniqueValues]);

  // Clear all filters
  const clearAllFilters = useCallback(() => {
    setSearchTerm("");
    setColumnFilters({});
    setDropdownFilters({});
    setSortConfigs([]);
    setPage(0);
  }, []);

  // Handle column visibility toggle
  const handleColumnVisibilityToggle = useCallback((columnId: string) => {
    setColumnVisibility(prev => ({
      ...prev,
      [columnId]: !prev[columnId]
    }));
  }, []);

  // Handle column menu
  const handleColumnMenuOpen = useCallback((event: React.MouseEvent<HTMLElement>) => {
    setColumnMenuAnchor(event.currentTarget);
  }, []);

  const handleColumnMenuClose = useCallback(() => {
    setColumnMenuAnchor(null);
  }, []);

  // Show/hide all columns
  const handleShowAllColumns = useCallback(() => {
    const allVisible: Record<string, boolean> = {};
    REPORT_COLUMNS.forEach(column => {
      allVisible[String(column.id)] = true;
    });
    setColumnVisibility(allVisible);
  }, []);

  const handleHideAllColumns = useCallback(() => {
    const allHidden: Record<string, boolean> = {};
    REPORT_COLUMNS.forEach(column => {
      allHidden[String(column.id)] = false;
    });
    // Keep at least the first few essential columns visible
    allHidden['TagID'] = true;
    allHidden['DeviceID'] = true;
    allHidden['Date'] = true;
    allHidden['LocationCell'] = true;
    allHidden['Shift'] = true;
    setColumnVisibility(allHidden);
  }, []);

  // Get sort direction for a column
  const getSortDirection = useCallback(
    (columnId: keyof ReportData): "asc" | "desc" | false => {
      const config = sortConfigs.find((config) => config.key === columnId);
      return config ? config.direction : false;
    },
    [sortConfigs]
  );

  // Get sort order number for a column (for multi-column sorting)
  const getSortOrder = useCallback(
    (columnId: keyof ReportData): number | undefined => {
      const index = sortConfigs.findIndex((config) => config.key === columnId);
      return index >= 0 ? index + 1 : undefined;
    },
    [sortConfigs]
  );

  // Handle comment modal
  const handleOpenCommentModal = useCallback((row: ReportData, rowIndex: number) => {
    setSelectedRow(row);
    setSelectedRowIndex(rowIndex);
    setCommentModalOpen(true);
  }, []);

  const handleCloseCommentModal = useCallback(() => {
    setCommentModalOpen(false);
    setSelectedRow(null);
    setSelectedRowIndex(-1);
  }, []);

  const handleSaveComment = useCallback((comment: string) => {
    if (onSaveComment && selectedRowIndex >= 0) {
      onSaveComment(selectedRowIndex, comment);
    }
  }, [onSaveComment, selectedRowIndex]);



  if (loading) {
    return (
      <Box sx={{ p: 3, textAlign: "center" }}>
        <Typography>Loading...</Typography>
      </Box>
    );
  }
  return (
    <Box sx={{ width: "100%" }}>
      {title && (
        <Typography variant="h6" gutterBottom component="div">
          {title}
        </Typography>
      )}

      {/* Search and Filter Controls */}
      <Box
        sx={{
          mb: 2,
          display: "flex",
          gap: 2,
          alignItems: "center",
          flexWrap: "wrap",
        }}
      >
        {searchable && (
          <TextField
            label="Search all columns"
            variant="outlined"
            size="small"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            sx={{ minWidth: 250 }}
          />
        )}

        {/* Column visibility toggle */}
        <Tooltip title="Show/Hide Columns">
          <Button
            variant="outlined"
            size="small"
            startIcon={<ViewColumnIcon />}
            onClick={handleColumnMenuOpen}
            sx={{ minWidth: 140 }}
          >
            Columns ({visibleColumns.length}/{REPORT_COLUMNS.length})
          </Button>
        </Tooltip>

        <Menu
          anchorEl={columnMenuAnchor}
          open={Boolean(columnMenuAnchor)}
          onClose={handleColumnMenuClose}
          slotProps={{
            paper: {
              style: {
                maxHeight: 400,
                width: 280,
              },
            },
          }}
        >
          <Box sx={{ p: 1 }}>
            <Box sx={{ display: 'flex', gap: 1, mb: 1 }}>
              <Button size="small" onClick={handleShowAllColumns}>
                Show All
              </Button>
              <Button size="small" onClick={handleHideAllColumns}>
                Hide All
              </Button>
            </Box>
            <Divider sx={{ mb: 1 }} />
            {REPORT_COLUMNS.map((column) => (
              <MenuItem key={String(column.id)} dense>
                <FormControlLabel
                  control={
                    <Checkbox
                      checked={columnVisibility[String(column.id)] !== false}
                      onChange={() => handleColumnVisibilityToggle(String(column.id))}
                      size="small"
                    />
                  }
                  label={column.label}
                  sx={{ width: '100%', margin: 0 }}
                />
              </MenuItem>
            ))}
          </Box>
        </Menu>

        {(searchTerm ||
          Object.keys(columnFilters).some((key) => columnFilters[key]) ||
          Object.keys(dropdownFilters).some((key) => dropdownFilters[key]?.length > 0) ||
          sortConfigs.length > 0) && (
            <Tooltip title="Clear all filters and sorting">
              <IconButton onClick={clearAllFilters} size="small">
                <ClearIcon />
              </IconButton>
            </Tooltip>
          )}

        {/* Active text filters display */}
        {Object.entries(columnFilters).map(([columnId, filterValue]) =>
          filterValue ? (
            <Chip
              key={`text-${columnId}`}
              label={`${REPORT_COLUMNS.find((col) => col.id === columnId)?.label
                }: ${filterValue}`}
              onDelete={() => handleColumnFilter(columnId, "")}
              size="small"
              variant="outlined"
            />
          ) : null
        )}

        {/* Active dropdown filters display */}
        {Object.entries(dropdownFilters).map(([columnId, selectedValues]) =>
          selectedValues.length > 0 ? (
            <Chip
              key={`dropdown-${columnId}`}
              label={`${REPORT_COLUMNS.find((col) => col.id === columnId)?.label
                }: ${selectedValues.length} selected`}
              onDelete={() => clearDropdownFilter(columnId)}
              size="small"
              variant="outlined"
              color="secondary"
            />
          ) : null
        )}

        {/* Active sorts display */}
        {sortConfigs.map((config, index) => (
          <Chip
            key={String(config.key)}
            label={`Sort ${index + 1}: ${REPORT_COLUMNS.find((col) => col.id === config.key)?.label
              } (${config.direction})`}
            onDelete={() => handleSort(config.key)}
            size="small"
            color="primary"
            variant="outlined"
          />
        ))}
      </Box>

      {/* Data count */}
      <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
        Showing {displayData.length} of {sortedData.length} rows
        {sortedData.length !== data.length &&
          ` (filtered from ${data.length} total)`}
      </Typography>

      {/* Table */}
      <Paper sx={{ width: "100%", overflow: "hidden" }}>
        <TableContainer
          sx={{
            overflowY: "visible",
            overflowX: "auto",
          }}
        >
          <Table stickyHeader aria-label="report table">
            <TableHead>
              <TableRow>
                {visibleColumns.map((column) => (
                  <TableCell
                    key={String(column.id)}
                    align={column.align}
                    style={{ minWidth: column.minWidth }}
                  >
                    <Box
                      sx={{ display: "flex", flexDirection: "column", gap: 1 }}
                    >
                      {/* Column header with sorting */}
                      <Box sx={{ display: "flex", alignItems: "center", justifyContent: "center" }}>
                        {column.sortable !== false ? (
                          <TableSortLabel
                            active={getSortDirection(column.id) !== false}
                            direction={getSortDirection(column.id) || "asc"}
                            onClick={() => handleSort(column.id)}
                          >
                            {column.label}
                            {getSortOrder(column.id) && (
                              <Typography
                                component="span"
                                variant="caption"
                                sx={{ ml: 0.5, fontWeight: "bold" }}
                              >
                                {getSortOrder(column.id)}
                              </Typography>
                            )}
                          </TableSortLabel>
                        ) : (
                          <Typography variant="subtitle2">
                            {column.label}
                          </Typography>
                        )}
                      </Box>

                      {/* Column filters */}
                      {column.filterable !== false && (
                        <Box sx={{ display: "flex", gap: 0.5, alignItems: "center" }}>
                          <TextField
                            size="small"
                            placeholder={`Filter ${column.label}`}
                            value={columnFilters[String(column.id)] || ""}
                            onChange={(e) =>
                              handleColumnFilter(
                                String(column.id),
                                e.target.value
                              )
                            }
                            onClick={(e) => e.stopPropagation()}
                            sx={{ minWidth: 120, flex: 1 }}
                            slotProps={{
                              input: {
                                startAdornment: (
                                  <FilterIcon
                                    sx={{
                                      fontSize: 16,
                                      mr: 0.5,
                                      color: "text.secondary",
                                    }}
                                  />
                                ),
                              },
                            }}
                          />
                          
                          {/* Dropdown filter button */}
                          <Tooltip title="Filter by values">
                            <IconButton
                              size="small"
                              onClick={(e) => handleFilterMenuOpen(e, String(column.id))}
                              sx={{ 
                                color: dropdownFilters[String(column.id)]?.length > 0 ? "primary.main" : "text.secondary",
                                minWidth: 24,
                                width: 24,
                                height: 24
                              }}
                            >
                              <ArrowDropDownIcon fontSize="small" />
                            </IconButton>
                          </Tooltip>

                          {/* Dropdown filter menu */}
                          <Menu
                            anchorEl={filterMenuAnchors[String(column.id)]}
                            open={Boolean(filterMenuAnchors[String(column.id)])}
                            onClose={() => handleFilterMenuClose(String(column.id))}
                            slotProps={{
                              paper: {
                                style: {
                                  maxHeight: 300,
                                  width: 250,
                                },
                              },
                            }}
                          >
                            <Box sx={{ p: 1 }}>
                              <Box sx={{ display: 'flex', gap: 1, mb: 1 }}>
                                <Button 
                                  size="small" 
                                  onClick={() => selectAllDropdownFilter(String(column.id))}
                                >
                                  Select All
                                </Button>
                                <Button 
                                  size="small" 
                                  onClick={() => clearDropdownFilter(String(column.id))}
                                >
                                  Clear
                                </Button>
                              </Box>
                              <Divider sx={{ mb: 1 }} />
                              <Box sx={{ maxHeight: 200, overflowY: 'auto' }}>
                                {(columnUniqueValues[String(column.id)] || []).map((value) => (
                                  <MenuItem key={value} dense>
                                    <FormControlLabel
                                      control={
                                        <Checkbox
                                          checked={dropdownFilters[String(column.id)]?.includes(value) || false}
                                          onChange={() => handleDropdownFilterToggle(String(column.id), value)}
                                          size="small"
                                        />
                                      }
                                      label={value}
                                      sx={{ width: '100%', margin: 0 }}
                                    />
                                  </MenuItem>
                                ))}
                              </Box>
                            </Box>
                          </Menu>
                        </Box>
                      )}
                    </Box>
                  </TableCell>
                ))}
              </TableRow>
            </TableHead>
            <TableBody>
              {displayData.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={visibleColumns.length} align="center">
                    <Typography
                      variant="body2"
                      color="text.secondary"
                      sx={{ py: 4 }}
                    >
                      {emptyMessage}
                    </Typography>
                  </TableCell>
                </TableRow>
              ) : (
                displayData.map((row, index) => {
                  const actualRowIndex = page * rowsPerPage + index;
                  return (
                    <TableRow hover role="checkbox" tabIndex={-1} key={index}>
                      {visibleColumns.map((column) => {
                        const value = row[column.id];
                        const cellStyle = getCellColor(column.id, value);

                        // Special handling for comment column
                        if (column.id === "comment") {
                          const hasComment = row.comment && row.comment.trim().length > 0;
                          const commentText = row.comment || "";

                          return (
                            <TableCell
                              key={String(column.id)}
                              align={column.align}
                              sx={{
                                maxWidth: 300,
                                minWidth: 150
                              }}
                            >
                              <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                                <Typography
                                  variant="body2"
                                  sx={{
                                    flex: 1,
                                    wordBreak: "break-word",
                                    whiteSpace: "pre-wrap",
                                    color: hasComment ? "text.primary" : "text.secondary",
                                    fontStyle: hasComment ? "normal" : "italic"
                                  }}
                                >
                                  {hasComment ? commentText : "No comment"}
                                </Typography>
                                <IconButton
                                  size="small"
                                  onClick={() => handleOpenCommentModal(row, actualRowIndex)}
                                  color="primary"
                                  sx={{ flexShrink: 0 }}
                                >
                                  <CommentIcon fontSize="small" />
                                </IconButton>
                              </Box>
                            </TableCell>
                          );
                        }

                        return (
                          <TableCell
                            key={String(column.id)}
                            align={column.align}
                            sx={cellStyle}
                          >
                            {column.format ? column.format(value) : String(value)}
                          </TableCell>
                        );
                      })}
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </TableContainer>

        {/* Pagination */}
        {paginated && (
          <TablePagination
            rowsPerPageOptions={[10, 30, 50, 100]}
            component="div"
            count={sortedData.length}
            rowsPerPage={rowsPerPage}
            page={page}
            onPageChange={handleChangePage}
            onRowsPerPageChange={handleChangeRowsPerPage}
          />
        )}
      </Paper>

      {/* Comment Modal */}
      {selectedRow && (
        <CommentModal
          open={commentModalOpen}
          onClose={handleCloseCommentModal}
          reportRow={selectedRow}
          onSaveComment={handleSaveComment}
        />
      )}
    </Box>
  );
};

export default ReportTable;
