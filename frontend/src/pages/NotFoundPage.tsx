import { useNavigate } from "react-router-dom";
import { Compass } from "lucide-react";
import { Button, Card, EmptyState } from "../components/ui";

export function NotFoundPage() {
  const navigate = useNavigate();
  return (
    <Card>
      <EmptyState
        title="Page not found"
        hint="The page you are looking for does not exist or may have moved."
        icon={<Compass size={28} />}
      />
      <div className="row" style={{ justifyContent: "center", paddingBottom: 24 }}>
        <Button variant="primary" onClick={() => navigate("/")}>
          Go to dashboard
        </Button>
      </div>
    </Card>
  );
}
