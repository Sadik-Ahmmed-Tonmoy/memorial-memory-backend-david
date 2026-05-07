import { NextFunction, Request, Response } from "express";

export const parseBody = (
	req: Request,
	res: Response,
	next: NextFunction
) => {
	try {
		// Handle case where all data is in 'data' field
		if (req.body.data) {
			const parsedData = JSON.parse(req.body.data);
			// Merge parsed data with existing body
			req.body = {
				...parsedData,
				...req.body, // Keep other fields like files info
			};
		}
		
		// Parse photoDescriptions if it exists and is a string
		if (req.body.photoDescriptions && typeof req.body.photoDescriptions === 'string') {
			req.body.photoDescriptions = JSON.parse(req.body.photoDescriptions);
			console.log('Parsed photoDescriptions:', req.body.photoDescriptions);
		}
		
		// Parse photoDescriptionUpdates if it exists and is a string
		if (req.body.photoDescriptionUpdates && typeof req.body.photoDescriptionUpdates === 'string') {
			req.body.photoDescriptionUpdates = JSON.parse(req.body.photoDescriptionUpdates);
		}
		
		// Parse deletedPhotos if it exists and is a string
		if (req.body.deletedPhotos && typeof req.body.deletedPhotos === 'string') {
			req.body.deletedPhotos = JSON.parse(req.body.deletedPhotos);
		}
		
		// Parse deletedVideos if it exists and is a string
		if (req.body.deletedVideos && typeof req.body.deletedVideos === 'string') {
			req.body.deletedVideos = JSON.parse(req.body.deletedVideos);
		}
		
		console.log('Final req.body:', req.body);
		next();
	} catch (error) {
		console.error('Parse body error:', error);
		return next(new Error(`Invalid JSON format: ${(error as Error).message}`));
	}
};