import prisma from "../config/prisma.js";
import { cleanText } from "../utils/validation.js";

const MAX_COMMENT_LENGTH = 1000;

const readReviewInput = (body) => {
  const rating = Number(body?.rating);
  const comment = cleanText(body?.comment, MAX_COMMENT_LENGTH);

  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    return { error: "Rating must be between 1 and 5." };
  }

  return comment ? { rating, comment } : { error: "Comment is required." };
};

const normalizeReview = (review, currentUser) => ({
  ...review,
  isOwner: currentUser ? review.username === currentUser : false,
});

export const getReviews = async (req, res) => {
  try {
    const reviews = await prisma.review.findMany({
      orderBy: { createdAt: "desc" },
      take: 200,
    });

    const currentUser = req.user?.username;
    res.json(reviews.map((review) => normalizeReview(review, currentUser)));
  } catch (error) {
    console.error("Error fetching reviews:", error);
    res.status(500).json({ message: "Server error" });
  }
};

export const addReview = async (req, res) => {
  try {
    const { rating, comment, error } = readReviewInput(req.body);
    const username = req.user.username;

    if (error) {
      return res.status(400).json({ success: false, message: error });
    }

    const review = await prisma.review.create({
      data: {
        username,
        rating,
        comment,
      },
    });

    res.json({
      success: true,
      review: normalizeReview(review, username),
    });
  } catch (error) {
    console.error("Error adding review:", error);
    res.status(500).json({ message: "Server error" });
  }
};

export const updateReview = async (req, res) => {
  try {
    const username = req.user.username;
    const { rating, comment, error } = readReviewInput(req.body);

    if (error) {
      return res.status(400).json({ success: false, message: error });
    }

    const review = await prisma.review.findFirst({
      where: {
        id: Number(req.params.id),
        username,
      },
    });

    if (!review) {
      return res.status(404).json({ success: false, message: "Review not found." });
    }

    const updated = await prisma.review.update({
      where: { id: review.id },
      data: {
        rating,
        comment,
      },
    });

    res.json({
      success: true,
      review: normalizeReview(updated, username),
    });
  } catch (error) {
    console.error("Error updating review:", error);
    res.status(500).json({ message: "Server error" });
  }
};

export const deleteReview = async (req, res) => {
  try {
    const username = req.user.username;
    const review = await prisma.review.findFirst({
      where: {
        id: Number(req.params.id),
        username,
      },
    });

    if (!review) {
      return res.status(404).json({ success: false, message: "Review not found." });
    }

    await prisma.review.delete({
      where: { id: review.id },
    });

    res.json({ success: true });
  } catch (error) {
    console.error("Error deleting review:", error);
    res.status(500).json({ message: "Server error" });
  }
};
