/*
[INPUT]  : t (translations)
[OUTPUT] : Data Settings surface
[POS]    : Settings page sub-component
[DECISION]: Delegate the whole data workflow to ExportCenter so the tab only exposes the three supported actions.
*/
import React from "react";
import ExportCenter from "../ExportCenter";

const DataSettings = ({ t }) => <ExportCenter t={t} />;

export default DataSettings;
