R-01 In specdrift/repair.js, apply(source, raw) returns an object when source is "export function allow(workspace, session) {\n  return true;\n}\n" and raw is "--- a/current.js\n+++ b/current.js\n@@ -2 +2 @@\n-  return true;\n+  return workspace.plan === 'Pro';".
R-02 In specdrift/repair.js, apply(source, raw) with the same source returns null when the two header lines of that raw patch name other.js instead of current.js.
R-03 In specdrift/repair.js, apply(source, raw) with the same source returns null when the added line of that raw patch is "+  return fetch('x');".
