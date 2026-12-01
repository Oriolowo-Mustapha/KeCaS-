using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace kecas.infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class _009_FareLocationLabel : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "ix_fares_category_published",
                table: "fares");

            migrationBuilder.AddColumn<string>(
                name: "location_label",
                table: "fares",
                type: "character varying(80)",
                maxLength: 80,
                nullable: true);

            migrationBuilder.CreateIndex(
                name: "ix_fares_category_location_published",
                table: "fares",
                columns: new[] { "category", "location_label" },
                unique: true,
                filter: "\"status\" = 'PUBLISHED' AND \"route_id\" IS NULL AND \"from_zone_id\" IS NULL AND \"to_zone_id\" IS NULL AND \"location_label\" IS NOT NULL");

            migrationBuilder.CreateIndex(
                name: "ix_fares_category_published",
                table: "fares",
                column: "category",
                unique: true,
                filter: "\"status\" = 'PUBLISHED' AND \"route_id\" IS NULL AND \"from_zone_id\" IS NULL AND \"to_zone_id\" IS NULL AND \"location_label\" IS NULL");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "ix_fares_category_location_published",
                table: "fares");

            migrationBuilder.DropIndex(
                name: "ix_fares_category_published",
                table: "fares");

            migrationBuilder.DropColumn(
                name: "location_label",
                table: "fares");

            migrationBuilder.CreateIndex(
                name: "ix_fares_category_published",
                table: "fares",
                column: "category",
                unique: true,
                filter: "\"status\" = 'PUBLISHED' AND \"route_id\" IS NULL AND \"from_zone_id\" IS NULL AND \"to_zone_id\" IS NULL");
        }
    }
}
