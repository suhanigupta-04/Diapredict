# Pima Indians Diabetes Dataset

Source: UCI Machine Learning Repository, "Pima Indians Diabetes Database"
(https://archive.ics.uci.edu/dataset/89/pima-indians-diabetes).

The Kaggle mirror used for the original project
(https://www.kaggle.com/datasets/uciml/pima-indians-diabetes-database)
distributes this data without a header row, as comma-separated values. This
local copy is byte-identical to the version distributed with the UCI
dataset and is stored here with the original 9 columns (no header) so the
download remains reproducible offline.

## Characteristics

- 768 records, 9 columns: 8 predictors plus the binary target `Outcome`.
- No missing-value cells are encoded as blanks; in this dataset missingness is
  represented by the sentinel value `0` in 7 of the 8 predictors
  (`Pregnancies` is a count and 0 is legitimate). Any preprocessing that
  treats 0 as missing is an explicit, documented decision of this project.
- Target: `Outcome` 0 = 500 records (65.1%), 1 = 268 records (34.9%).
- Clinical domain: 21+ years old women of Pima Indian heritage, recruited
  from the Arizona Pima population. Results from this dataset do not
  generalise to other populations.
