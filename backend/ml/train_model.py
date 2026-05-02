import pandas as pd
from sklearn.model_selection import train_test_split
from sklearn.linear_model import LogisticRegression
from sklearn.preprocessing import OneHotEncoder
from sklearn.compose import ColumnTransformer
from sklearn.pipeline import Pipeline
from sklearn.metrics import classification_report
import joblib

# Load dataset
df = pd.read_csv("../reward_log_dataset.csv")

print("Dataset shape:", df.shape)
print(df.head())

# Features
X = df[
    [
        "masteryScore",
        "diversityScore",
        "overallSuccessRate",
        "totalAttempts",
        "durationSeconds",
        "contentType",
    ]
]

# Target
y = df["success"]

# Separate numeric and categorical features
numeric_features = [
    "masteryScore",
    "diversityScore",
    "overallSuccessRate",
    "totalAttempts",
    "durationSeconds",
]

categorical_features = ["contentType"]

# Preprocessing
preprocessor = ColumnTransformer(
    transformers=[
        ("num", "passthrough", numeric_features),
        ("cat", OneHotEncoder(), categorical_features),
    ]
)


# Logistic Regression Pipeline
model = Pipeline(
    steps=[
        ("preprocessor", preprocessor),
        ("classifier", LogisticRegression(max_iter=1000)),
    ]
)

# Train/Test Split
X_train, X_test, y_train, y_test = train_test_split(
    X, y, test_size=0.2, random_state=42
)

# Train model
model.fit(X_train, y_train)

# Extract coefficients
classifier = model.named_steps["classifier"]
preprocessor = model.named_steps["preprocessor"]

feature_names = (
    numeric_features +
    list(preprocessor.named_transformers_["cat"]
         .get_feature_names_out(categorical_features))
)

coefficients = classifier.coef_[0]

print("\nLearned Coefficients:")
for name, coef in zip(feature_names, coefficients):
    print(f"{name}: {coef:.4f}")

# Evaluate
y_pred = model.predict(X_test)

print("\nClassification Report:")
print(classification_report(y_test, y_pred))

# Save model
joblib.dump(model, "logistic_model.pkl")
print("\nModel saved as logistic_model.pkl")