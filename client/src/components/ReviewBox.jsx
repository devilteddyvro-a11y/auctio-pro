import React, { useState, useEffect } from "react";
import { Star, Send, CheckCircle2, MessageSquareHeart } from "lucide-react";
import { apiUrl, getOrCreateSessionId, getSavedUserName } from "../utils/socket";

export function ReviewBox({ source = "home", userName: propUserName = "", roomCode = null }) {
  const [rating, setRating] = useState(0);
  const [hoverRating, setHoverRating] = useState(0);
  const [comment, setComment] = useState("");
  const [reviewerName, setReviewerName] = useState(propUserName || getSavedUserName() || "");
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState("");
  const [reviewsData, setReviewsData] = useState({ reviews: [], total: 0, avgRating: 0 });

  useEffect(() => {
    if (propUserName && !reviewerName) {
      setReviewerName(propUserName);
    }
  }, [propUserName, reviewerName]);

  const fetchReviews = () => {
    fetch(apiUrl("/api/reviews"))
      .then(res => (res.ok ? res.json() : null))
      .then(data => {
        if (data && Array.isArray(data.reviews)) {
          setReviewsData(data);
        }
      })
      .catch(() => {});
  };

  useEffect(() => {
    fetchReviews();
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (rating < 1 || rating > 5) {
      setError("Please select a star rating from 1 to 5.");
      return;
    }
    setError("");
    setSubmitting(true);

    try {
      const res = await fetch(apiUrl("/api/reviews"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId: getOrCreateSessionId(),
          userName: reviewerName.trim() || "Cricket Fan",
          roomCode,
          rating,
          comment: comment.trim(),
          source
        })
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setError(data.error || "Could not submit review.");
      } else {
        setSubmitted(true);
        setComment("");
        fetchReviews();
      }
    } catch {
      setError("Network error while saving your review.");
    } finally {
      setSubmitting(false);
    }
  };

  const activeStars = hoverRating || rating;

  return (
    <div className="bg-[#0e1424] border border-slate-800 rounded-2xl p-5 sm:p-6 shadow-2xl">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-2">
          <div className="p-2 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-400">
            <MessageSquareHeart className="w-4 h-4" />
          </div>
          <h3 className="text-base font-bold text-white">Website Review & Feedback</h3>
        </div>

        {reviewsData.total > 0 && (
          <div className="px-2.5 py-1 rounded-full bg-amber-400/10 border border-amber-400/30 text-amber-300 text-xs font-bold flex items-center gap-1">
            <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
            <span>{reviewsData.avgRating} / 5</span>
            <span className="text-slate-400 font-normal">({reviewsData.total})</span>
          </div>
        )}
      </div>

      {/* Single combined prompt sentence requested by user */}
      <p className="text-xs sm:text-sm text-slate-300 mb-4 leading-relaxed">
        Did you face any issues, have any recommendations, or want to share what you liked the most about our website — and how would you rate it?
      </p>

      {submitted ? (
        <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
            <span>Thank you for your review and {rating}-star rating!</span>
          </div>
          <button
            type="button"
            onClick={() => {
              setSubmitted(false);
              setRating(0);
            }}
            className="text-[11px] font-bold underline text-emerald-200 hover:text-white shrink-0"
          >
            Write another
          </button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-3">
          {/* Star Rating Row */}
          <div className="flex items-center justify-between bg-slate-900/70 border border-slate-800 rounded-xl px-3.5 py-2.5">
            <span className="text-xs font-semibold text-slate-300">Rate the website:</span>
            <div className="flex items-center gap-1">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  onClick={() => setRating(star)}
                  onMouseEnter={() => setHoverRating(star)}
                  onMouseLeave={() => setHoverRating(0)}
                  className="p-1 transition-transform hover:scale-110"
                  aria-label={`Rate ${star} out of 5`}
                >
                  <Star
                    className={`w-5 h-5 transition ${
                      star <= activeStars
                        ? "fill-amber-400 text-amber-400"
                        : "text-slate-600"
                    }`}
                  />
                </button>
              ))}
            </div>
          </div>

          <input
            type="text"
            value={reviewerName}
            onChange={(e) => setReviewerName(e.target.value)}
            placeholder="Your name (optional)"
            maxLength={32}
            className="w-full px-3.5 py-2 bg-slate-900 border border-slate-700/80 rounded-xl text-slate-100 placeholder-slate-500 text-xs focus:outline-none focus:border-amber-400 transition"
          />

          <textarea
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder="Write your issues, recommendations, or favorite part here..."
            rows={3}
            maxLength={800}
            className="w-full px-3.5 py-2.5 bg-slate-900 border border-slate-700/80 rounded-xl text-slate-100 placeholder-slate-500 text-xs focus:outline-none focus:border-amber-400 transition resize-none"
          />

          {error && (
            <div className="text-xs text-rose-400 bg-rose-500/10 border border-rose-500/20 px-3 py-2 rounded-lg">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 px-4 rounded-xl font-bold text-xs bg-gradient-to-r from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 text-slate-950 shadow-lg shadow-amber-500/15 active:scale-[0.98] transition flex items-center justify-center gap-2"
          >
            <Send className="w-3.5 h-3.5" />
            <span>{submitting ? "Submitting..." : "Submit Review"}</span>
          </button>
        </form>
      )}

      {/* Recent Community Reviews */}
      {reviewsData.reviews.length > 0 && (
        <div className="mt-4 pt-3 border-t border-slate-800/80 space-y-2 max-h-40 overflow-y-auto pr-1 custom-scrollbar">
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
            Recent Reviews
          </div>
          {reviewsData.reviews.slice(0, 4).map((rev) => (
            <div key={rev.id} className="p-2.5 rounded-xl bg-slate-950/60 border border-slate-800/70 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-slate-200 truncate">{rev.user_name}</span>
                <span className="flex items-center gap-0.5 text-amber-400 shrink-0 font-bold text-[11px]">
                  {"★".repeat(rev.rating)}
                  <span className="text-slate-600">{"★".repeat(Math.max(0, 5 - rev.rating))}</span>
                </span>
              </div>
              {rev.comment && (
                <p className="text-[11px] text-slate-400 mt-1 break-words">{rev.comment}</p>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
