# Requirements Document

## Introduction

This feature involves creating a web application that allows users to upload images (including clipboard paste functionality) and send them to LM Studio along with a predefined prompt for analysis. The application will be containerized using Docker for easy deployment and include a configuration system for easy customization of settings like LM Studio endpoint and prompts.

## Requirements

### Requirement 1

**User Story:** As a user, I want to upload images through a web interface, so that I can analyze Monster Hunter Wilds talisman screenshots using LM Studio.

#### Acceptance Criteria

1. WHEN the user accesses the web page THEN the system SHALL display an image upload field
2. WHEN the user clicks the upload field THEN the system SHALL open a file browser for image selection
3. WHEN the user selects an image file THEN the system SHALL display a preview of the uploaded image
4. WHEN the user uploads a non-image file THEN the system SHALL display an error message and reject the upload

### Requirement 2

**User Story:** As a user, I want to paste images from my clipboard directly into the web interface, so that I can quickly analyze screenshots without saving them to disk first.

#### Acceptance Criteria

1. WHEN the user pastes content using Ctrl+V THEN the system SHALL detect if the clipboard contains an image
2. WHEN the clipboard contains an image THEN the system SHALL display the pasted image in the preview area
3. WHEN the clipboard does not contain an image THEN the system SHALL show an appropriate message
4. WHEN an image is pasted THEN the system SHALL replace any previously uploaded image

### Requirement 3

**User Story:** As a user, I want the system to automatically send my uploaded image along with the Monster Hunter Wilds talisman parsing prompt to LM Studio, so that I can get structured CSV analysis results.

#### Acceptance Criteria

1. WHEN an image is uploaded or pasted THEN the system SHALL automatically combine it with the predefined prompt from prompt.txt
2. WHEN the image and prompt are ready THEN the system SHALL send a request to the configured LM Studio endpoint
3. WHEN LM Studio responds THEN the system SHALL display the analysis results in a formatted text area
4. WHEN the LM Studio request fails THEN the system SHALL display an error message with details

### Requirement 4

**User Story:** As an administrator, I want a configuration file to customize LM Studio settings and prompts, so that I can easily modify the application behavior without changing code.

#### Acceptance Criteria

1. WHEN the application starts THEN the system SHALL load configuration from a JSON configuration file
2. WHEN the configuration file is missing THEN the system SHALL create a default configuration file
3. WHEN the configuration is updated THEN the system SHALL use the new settings without requiring application restart
4. IF the configuration contains invalid values THEN the system SHALL use default values and log warnings

### Requirement 5

**User Story:** As a user, I want the web application to be easily deployable using Docker containers, so that I can deploy it consistently across different environments.

#### Acceptance Criteria

1. WHEN the application is deployed using Docker THEN the system SHALL serve all static files correctly
2. WHEN API requests are made THEN the system SHALL handle them through the containerized backend
3. WHEN file uploads occur THEN the system SHALL handle them within Docker container limits
4. WHEN the application runs in Docker THEN the system SHALL maintain all functionality including image upload and LM Studio communication
5. WHEN using Docker Compose THEN the system SHALL support both development and production configurations

### Requirement 6

**User Story:** As a user, I want to see the analysis results in a clear, readable format, so that I can easily understand the parsed talisman data.

#### Acceptance Criteria

1. WHEN LM Studio returns results THEN the system SHALL display them in a monospace text area for CSV readability
2. WHEN results are displayed THEN the system SHALL provide a copy-to-clipboard button for the CSV data
3. WHEN the analysis is in progress THEN the system SHALL show a loading indicator
4. WHEN multiple analyses are performed THEN the system SHALL maintain a history of recent results
5. WHEN the copy button is clicked THEN the system SHALL copy the CSV data to clipboard and show confirmation feedback

### Requirement 7

**User Story:** As a user, I want the frontend to properly receive and handle all types of responses from LM Studio service, so that I can see both successful results and error messages clearly.

#### Acceptance Criteria

1. WHEN LM Studio returns a successful response THEN the system SHALL parse and display the content appropriately
2. WHEN LM Studio returns an error response THEN the system SHALL display the error message to the user
3. WHEN LM Studio service is unavailable THEN the system SHALL show a connection error message
4. WHEN the response takes too long THEN the system SHALL implement a timeout and notify the user
5. WHEN the response format is unexpected THEN the system SHALL handle it gracefully and show a parsing error message

### Requirement 8

**User Story:** As a user, I want to see example images and try the analysis functionality with sample data, so that I can understand how the tool works before uploading my own screenshots.

#### Acceptance Criteria

1. WHEN the user accesses the web interface THEN the system SHALL display a sample image from the assets folder
2. WHEN the user clicks on the sample image THEN the system SHALL load it as if it were uploaded
3. WHEN the sample image is loaded THEN the system SHALL enable the analysis button for demonstration
4. WHEN the user analyzes the sample image THEN the system SHALL show expected CSV output format
5. WHEN multiple sample images exist THEN the system SHALL provide navigation between different examples