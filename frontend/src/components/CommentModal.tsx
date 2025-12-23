import React, { useState, useEffect } from "react";
import {
    Dialog,
    DialogTitle,
    DialogContent,
    DialogActions,
    Button,
    TextField,
    Box,
    Typography,
    Chip,
} from "@mui/material";
import { ReportData } from "../types";

interface CommentModalProps {
    open: boolean;
    onClose: () => void;
    reportRow: ReportData;
    onSaveComment: (comment: string) => void;
}

const CommentModal: React.FC<CommentModalProps> = ({
    open,
    onClose,
    reportRow,
    onSaveComment,
}) => {
    const [comment, setComment] = useState("");
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        if (open && reportRow) {
            setComment(reportRow.comment || "");
        }
    }, [open, reportRow]);

    const handleSave = async () => {
        setSaving(true);
        try {
            await onSaveComment(comment);
            onClose();
        } finally {
            setSaving(false);
        }
    };

    const handleCancel = () => {
        setComment(reportRow.comment || "");
        onClose();
    };

    if (!reportRow) return null;

    return (
        <Dialog
            open={open}
            onClose={handleCancel}
            maxWidth="sm"
            fullWidth
        >
            <DialogTitle>
                <Typography variant="h6" component="div">
                    Comment for Report Row
                </Typography>
            </DialogTitle>

            <DialogContent>
                <TextField
                    fullWidth
                    multiline
                    rows={4}
                    label="Comment"
                    value={comment}
                    onChange={(e) => setComment(e.target.value)}
                    placeholder="Enter your comment here..."
                    sx={{ mt: 1 }}
                />
            </DialogContent>

            <DialogActions>
                <Button onClick={handleCancel} disabled={saving}>Cancel</Button>
                <Button onClick={handleSave} variant="contained" disabled={saving}>
                    {saving ? "Saving..." : "Save"}
                </Button>
            </DialogActions>
        </Dialog>
    );
};

export default CommentModal;